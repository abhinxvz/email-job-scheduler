'use client'

import { useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/hooks/useAuth'
import { emailAPI } from '@/lib/api'
import toast from 'react-hot-toast'
import Papa from 'papaparse'
import { ArrowLeft, Paperclip, Clock, Upload, Bold, Italic, Underline, List, ListOrdered, Link2, Undo, Redo, Type } from 'lucide-react'

export default function ComposePage() {
  const router = useRouter()
  const { user } = useAuth()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [recipientEmails, setRecipientEmails] = useState<string[]>([])
  const [emailInput, setEmailInput] = useState('')
  const [delay, setDelay] = useState('2000')
  const [hourlyLimit, setHourlyLimit] = useState('200')
  const [isSubmitting, setIsSubmitting] = useState(false)
  
  // Fake state for "Send Later" popover
  const [showDatePicker, setShowDatePicker] = useState(false)
  const [startTime, setStartTime] = useState('')

  if (!user) return null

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
          }
        })
        const uniqueEmails = Array.from(new Set([...recipientEmails, ...emails]))
        setRecipientEmails(uniqueEmails)
        toast.success(`Extracted valid leads`)
      }
    })
  }

  const handleAddEmail = (value: string) => {
    const email = value.trim().replace(',', '')
    if (!email) return
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (emailRegex.test(email) && !recipientEmails.includes(email)) {
      setRecipientEmails(prev => [...prev, email])
    }
    setEmailInput('')
  }

  const handleSend = async () => {
    let currentEmails = [...recipientEmails]
    
    const pendingEmail = emailInput.trim().replace(',', '')
    if (pendingEmail) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
      if (emailRegex.test(pendingEmail) && !currentEmails.includes(pendingEmail)) {
        currentEmails.push(pendingEmail)
        setRecipientEmails(currentEmails)
        setEmailInput('')
      }
    }

    if (!subject || !body || currentEmails.length === 0) {
      toast.error('Subject, body, and at least one recipient are required')
      return
    }

    setIsSubmitting(true)
    try {
      await emailAPI.schedule({
        accountId: user.id,
        recipientEmails: currentEmails,
        subject,
        body,
        startTime: startTime ? new Date(startTime).toISOString() : new Date().toISOString(),
        delayBetweenEmails: parseInt(delay) || 2000,
        hourlyLimit: parseInt(hourlyLimit) || 200,
        senderEmail: user.email,
      })
      toast.success('Campaign scheduled successfully')
      router.push('/dashboard')
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to schedule campaign')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#1C1C1E] p-4 flex">
      <div className="bg-white w-full rounded-xl flex flex-col shadow-2xl overflow-hidden h-[calc(100vh-2rem)]">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 shrink-0">
          <div className="flex items-center gap-4">
            <button onClick={() => router.push('/dashboard')} className="text-gray-500 hover:text-gray-800">
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="text-lg font-semibold text-gray-900">Compose New Email</h1>
          </div>
          <div className="flex items-center gap-4 relative">
            <button className="text-gray-400 hover:text-gray-600">
              <Paperclip className="w-5 h-5" />
            </button>
            <button 
              onClick={() => setShowDatePicker(!showDatePicker)}
              className="text-gray-400 hover:text-gray-600"
            >
              <Clock className="w-5 h-5" />
            </button>
            
            <button 
              onClick={handleSend}
              disabled={isSubmitting}
              className={`px-6 py-1.5 rounded-full font-medium text-sm transition-colors ${
                startTime 
                  ? 'bg-primary text-white hover:bg-primary/90' 
                  : 'bg-white border-2 border-primary text-primary hover:bg-primary/5'
              }`}
            >
              {isSubmitting ? 'Sending...' : (startTime ? 'Send' : 'Send Later')}
            </button>

            {/* Mock Date Picker Popover */}
            {showDatePicker && (
              <div className="absolute top-12 right-0 w-64 bg-white border border-gray-100 shadow-xl rounded-xl p-2 z-50">
                <div className="p-2 border-b border-gray-50">
                   <p className="text-xs font-bold text-gray-800 mb-2">Send Later</p>
                   <input 
                     type="datetime-local" 
                     className="w-full text-sm outline-none text-gray-600" 
                     onChange={(e) => setStartTime(e.target.value)}
                   />
                </div>
                <div className="p-2 flex justify-end gap-2 mt-2">
                  <button onClick={() => setShowDatePicker(false)} className="text-xs font-semibold text-gray-500 px-3 py-1">Cancel</button>
                  <button onClick={() => setShowDatePicker(false)} className="text-xs font-semibold text-primary px-3 py-1 rounded-full border border-primary">Done</button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Form Content */}
        <div className="flex-1 overflow-auto p-8 max-w-4xl mx-auto w-full">
          
          <div className="space-y-6">
            {/* From */}
            <div className="flex items-center gap-4">
              <label className="text-sm font-semibold text-gray-500 w-12">From</label>
              <div className="bg-gray-100 px-3 py-1.5 rounded-md text-sm text-gray-800 font-medium cursor-pointer flex items-center gap-2">
                {user.email} <span className="text-gray-400 text-xs">▼</span>
              </div>
            </div>

            {/* To */}
            <div className="flex items-center gap-4 border-b border-gray-100 pb-2">
              <label className="text-sm font-semibold text-gray-500 w-12">To</label>
              <div className="flex-1 flex flex-wrap gap-2 items-center">
                {recipientEmails.slice(0, 3).map((email, idx) => (
                  <span key={idx} className="px-2 py-1 bg-green-50 text-green-700 border border-green-200 rounded-full text-xs font-medium">
                    {email}
                  </span>
                ))}
                {recipientEmails.length > 3 && (
                  <span className="px-2 py-1 bg-green-50 text-green-700 border border-green-200 rounded-full text-xs font-medium">
                    +{recipientEmails.length - 3}
                  </span>
                )}
                <input 
                  type="text" 
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',' || e.key === ' ') {
                      e.preventDefault()
                      handleAddEmail(emailInput)
                    } else if (e.key === 'Backspace' && !emailInput && recipientEmails.length > 0) {
                      setRecipientEmails(prev => prev.slice(0, -1))
                    }
                  }}
                  onBlur={() => handleAddEmail(emailInput)}
                  className="flex-1 min-w-[200px] outline-none text-sm text-gray-800 bg-transparent" 
                  placeholder={recipientEmails.length === 0 ? "recipient@example.com (press Enter)" : ""}
                />
              </div>
              <input type="file" accept=".csv" className="hidden" ref={fileInputRef} onChange={handleFileUpload} />
              <button 
                onClick={() => fileInputRef.current?.click()}
                className="text-primary text-sm font-semibold flex items-center gap-1 hover:text-primary/80"
              >
                <Upload className="w-4 h-4" /> Upload List
              </button>
            </div>

            {/* Subject */}
            <div className="flex items-center gap-4 border-b border-gray-100 pb-2">
              <label className="text-sm font-semibold text-gray-500 w-12">Subject</label>
              <input 
                type="text" 
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="flex-1 outline-none text-sm font-medium text-gray-800 placeholder:font-normal placeholder:text-gray-300"
                placeholder="Subject"
              />
            </div>

            {/* Settings */}
            <div className="flex items-center gap-8 py-2">
              <div className="flex items-center gap-3">
                <label className="text-sm font-semibold text-gray-800">Delay between 2 emails</label>
                <input 
                  type="number" 
                  value={delay}
                  onChange={(e) => setDelay(e.target.value)}
                  className="w-16 px-2 py-1 border border-gray-200 rounded-md outline-none text-sm text-gray-600 text-center" 
                />
              </div>
              <div className="flex items-center gap-3">
                <label className="text-sm font-semibold text-gray-800">Hourly Limit</label>
                <input 
                  type="number"
                  value={hourlyLimit}
                  onChange={(e) => setHourlyLimit(e.target.value)}
                  className="w-16 px-2 py-1 border border-gray-200 rounded-md outline-none text-sm text-gray-600 text-center" 
                />
              </div>
            </div>

            {/* Editor Area */}
            <div className="mt-4 border border-gray-100 rounded-xl bg-gray-50/50 flex flex-col h-[500px]">
               {/* Toolbar */}
               <div className="flex items-center gap-2 px-4 py-3 border-b border-gray-100 bg-white rounded-t-xl overflow-x-auto">
                 <button className="p-1.5 text-gray-400 hover:text-gray-800"><Undo className="w-4 h-4" /></button>
                 <button className="p-1.5 text-gray-400 hover:text-gray-800"><Redo className="w-4 h-4" /></button>
                 <div className="w-[1px] h-4 bg-gray-200 mx-1"></div>
                 <button className="p-1.5 text-gray-400 hover:text-gray-800"><Type className="w-4 h-4" /></button>
                 <div className="w-[1px] h-4 bg-gray-200 mx-1"></div>
                 <button className="p-1.5 text-gray-400 hover:text-gray-800"><Bold className="w-4 h-4" /></button>
                 <button className="p-1.5 text-gray-400 hover:text-gray-800"><Italic className="w-4 h-4" /></button>
                 <button className="p-1.5 text-gray-400 hover:text-gray-800"><Underline className="w-4 h-4" /></button>
                 <div className="w-[1px] h-4 bg-gray-200 mx-1"></div>
                 <button className="p-1.5 text-gray-400 hover:text-gray-800"><List className="w-4 h-4" /></button>
                 <button className="p-1.5 text-gray-400 hover:text-gray-800"><ListOrdered className="w-4 h-4" /></button>
                 <div className="w-[1px] h-4 bg-gray-200 mx-1"></div>
                 <button className="p-1.5 text-gray-400 hover:text-gray-800"><Link2 className="w-4 h-4" /></button>
               </div>
               {/* Textarea */}
               <textarea 
                 value={body}
                 onChange={(e) => setBody(e.target.value)}
                 className="flex-1 p-6 bg-transparent outline-none resize-none text-sm text-gray-800 placeholder:text-gray-400"
                 placeholder="Type Your Reply..."
               />
            </div>
            
          </div>

        </div>
      </div>
    </div>
  )
}
