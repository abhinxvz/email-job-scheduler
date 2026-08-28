'use client'

import { useState, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { emailAPI } from '@/lib/api'
import toast from 'react-hot-toast'
import Papa from 'papaparse'
import { motion, AnimatePresence } from 'framer-motion'
import { X, UploadCloud, Send, Clock, ShieldAlert, AlignLeft, AtSign } from 'lucide-react'

interface CreateJobModalProps {
  isOpen: boolean
  onClose: () => void
}

export function CreateJobModal({ isOpen, onClose }: CreateJobModalProps) {
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [startTime, setStartTime] = useState('')
  const [delayBetweenEmails, setDelayBetweenEmails] = useState(2000)
  const [hourlyLimit, setHourlyLimit] = useState(200)
  const [senderEmail, setSenderEmail] = useState('noreply@example.com')
  const [recipientEmails, setRecipientEmails] = useState<string[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const queryClient = useQueryClient()

  if (!isOpen) return null

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    Papa.parse(file, {
      complete: (results) => {
        const emails: string[] = []
        results.data.forEach((row: any) => {
          if (Array.isArray(row)) {
            row.forEach((cell) => {
              if (typeof cell === 'string' && cell.includes('@')) {
                const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
                if (emailRegex.test(cell.trim())) {
                  emails.push(cell.trim())
                }
              }
            })
          } else if (typeof row === 'object') {
            Object.values(row).forEach((value: any) => {
              if (typeof value === 'string' && value.includes('@')) {
                const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
                if (emailRegex.test(value.trim())) {
                  emails.push(value.trim())
                }
              }
            })
          }
        })

        const uniqueEmails = Array.from(new Set(emails))
        setRecipientEmails(uniqueEmails)
        toast.success(`Extracted ${uniqueEmails.length} valid leads`)
      },
      error: (error) => {
        toast.error('Failed to parse leads file')
        console.error('CSV parse error:', error)
      },
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!subject || !body) {
      toast.error('Subject and body are required')
      return
    }

    if (recipientEmails.length === 0) {
      toast.error('Please upload a leads list (CSV)')
      return
    }

    if (!startTime) {
      toast.error('Start time is required')
      return
    }

    setIsSubmitting(true)

    try {
      await emailAPI.schedule({
        recipientEmails,
        subject,
        body,
        startTime: new Date(startTime).toISOString(),
        delayBetweenEmails,
        hourlyLimit,
        senderEmail,
      })

      toast.success(`Successfully queued ${recipientEmails.length} emails`)
      queryClient.invalidateQueries({ queryKey: ['scheduled-emails'] })
      
      setSubject('')
      setBody('')
      setStartTime('')
      setRecipientEmails([])
      if (fileInputRef.current) fileInputRef.current.value = ''
      
      onClose()
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Scheduling failed')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AnimatePresence>
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
        <motion.div 
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          className="glass-panel max-w-3xl w-full max-h-[90vh] overflow-y-auto"
        >
          <div className="p-8">
            <div className="flex justify-between items-center mb-8 pb-4 border-b border-white/10">
              <div>
                <h2 className="text-2xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-white to-gray-400">
                  New Campaign
                </h2>
                <p className="text-sm text-muted-foreground mt-1">Configure your outreach sequence and schedule.</p>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-full hover:bg-white/10 transition-colors text-muted-foreground hover:text-white"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-semibold text-gray-300 mb-2 flex items-center gap-2">
                      <AtSign className="w-4 h-4 text-primary" /> Subject Line
                    </label>
                    <input
                      type="text"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className="glass-input w-full"
                      placeholder="e.g. Quick question regarding your infrastructure..."
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-gray-300 mb-2 flex items-center gap-2">
                      <AlignLeft className="w-4 h-4 text-primary" /> Email Body
                    </label>
                    <textarea
                      value={body}
                      onChange={(e) => setBody(e.target.value)}
                      rows={8}
                      className="glass-input w-full resize-none font-mono text-sm"
                      placeholder="Hi {{first_name}},&#10;&#10;I noticed..."
                      required
                    />
                  </div>
                </div>

                <div className="space-y-4 bg-white/5 p-4 rounded-xl border border-white/5">
                  <div>
                    <label className="block text-sm font-semibold text-gray-300 mb-2 flex items-center gap-2">
                      <UploadCloud className="w-4 h-4 text-primary" /> Upload Leads
                    </label>
                    <div className="relative group cursor-pointer">
                       <input
                        ref={fileInputRef}
                        type="file"
                        accept=".csv,.txt"
                        onChange={handleFileUpload}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                      />
                      <div className="glass-input w-full flex flex-col items-center justify-center py-6 border-dashed border-2 group-hover:border-primary/50 transition-colors">
                         <UploadCloud className="w-8 h-8 text-muted-foreground group-hover:text-primary transition-colors mb-2" />
                         <span className="text-sm text-muted-foreground group-hover:text-white transition-colors">Drop CSV or click to browse</span>
                      </div>
                    </div>
                    {recipientEmails.length > 0 && (
                      <motion.p initial={{opacity:0, height:0}} animate={{opacity:1, height:'auto'}} className="mt-3 text-sm text-emerald-400 font-medium flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                        {recipientEmails.length} leads extracted
                      </motion.p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-4 pt-4 border-t border-white/10">
                    <div>
                      <label className="block text-sm font-semibold text-gray-300 mb-2 flex items-center gap-2">
                        <Clock className="w-4 h-4 text-primary" /> Start Time
                      </label>
                      <input
                        type="datetime-local"
                        value={startTime}
                        onChange={(e) => setStartTime(e.target.value)}
                        className="glass-input w-full text-sm [&::-webkit-calendar-picker-indicator]:invert"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-gray-300 mb-2 flex items-center gap-2">
                        <ShieldAlert className="w-4 h-4 text-primary" /> Hourly Limit
                      </label>
                      <input
                        type="number"
                        value={hourlyLimit}
                        onChange={(e) => setHourlyLimit(parseInt(e.target.value))}
                        min={1}
                        className="glass-input w-full"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                     <div>
                        <label className="block text-sm font-semibold text-gray-300 mb-2">Delay (ms)</label>
                        <input
                          type="number"
                          value={delayBetweenEmails}
                          onChange={(e) => setDelayBetweenEmails(parseInt(e.target.value))}
                          min={1000}
                          step={1000}
                          className="glass-input w-full"
                        />
                     </div>
                     <div>
                        <label className="block text-sm font-semibold text-gray-300 mb-2">Sender Email</label>
                        <input
                          type="email"
                          value={senderEmail}
                          onChange={(e) => setSenderEmail(e.target.value)}
                          className="glass-input w-full"
                          required
                        />
                     </div>
                  </div>

                </div>
              </div>

              <div className="flex justify-end space-x-4 pt-6 border-t border-white/10">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-6 py-2.5 rounded-xl text-gray-300 hover:bg-white/10 transition-colors font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-6 py-2.5 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-colors disabled:opacity-50 flex items-center gap-2 font-medium shadow-lg shadow-primary/20"
                >
                  {isSubmitting ? (
                     <><div className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" /> Scheduling...</>
                  ) : (
                     <><Send className="w-4 h-4" /> Schedule Campaign</>
                  )}
                </button>
              </div>
            </form>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  )
}
