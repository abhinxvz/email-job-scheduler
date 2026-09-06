'use client'

import { useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/hooks/useAuth'
import { emailAPI } from '@/lib/api'
import toast from 'react-hot-toast'
import Papa from 'papaparse'
import {
  ArrowLeft,
  Paperclip,
  Clock,
  Upload,
  Bold,
  Italic,
  Underline,
  List,
  ListOrdered,
  Link2,
  Undo,
  Redo,
  Type,
  X,
  FileText
} from 'lucide-react'

export default function ComposePage() {
  const router = useRouter()
  const { user } = useAuth()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const attachmentInputRef = useRef<HTMLInputElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [history, setHistory] = useState<string[]>([''])
  const [historyIndex, setHistoryIndex] = useState(0)

  const [recipientEmails, setRecipientEmails] = useState<string[]>([])
  const [emailInput, setEmailInput] = useState('')
  const [delay, setDelay] = useState('2000')
  const [hourlyLimit, setHourlyLimit] = useState('200')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [attachments, setAttachments] = useState<string[]>([])
  
  // "Send Later" popover
  const [showDatePicker, setShowDatePicker] = useState(false)
  const [startTime, setStartTime] = useState('')

  if (!user) return null

  // Push new state to undo/redo history
  const updateBodyWithHistory = (newBody: string) => {
    const updatedHistory = history.slice(0, historyIndex + 1)
    updatedHistory.push(newBody)
    setHistory(updatedHistory)
    setHistoryIndex(updatedHistory.length - 1)
    setBody(newBody)
  }

  const handleBodyChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value
    setBody(val)
    const updatedHistory = history.slice(0, historyIndex + 1)
    updatedHistory.push(val)
    setHistory(updatedHistory)
    setHistoryIndex(updatedHistory.length - 1)
  }

  const handleUndo = () => {
    if (historyIndex > 0) {
      const prevIndex = historyIndex - 1
      setHistoryIndex(prevIndex)
      setBody(history[prevIndex])
    }
  }

  const handleRedo = () => {
    if (historyIndex < history.length - 1) {
      const nextIndex = historyIndex + 1
      setHistoryIndex(nextIndex)
      setBody(history[nextIndex])
    }
  }

  // Format insertion in textarea
  const applyFormat = (prefix: string, suffix: string = '', defaultText: string = '') => {
    const textarea = textareaRef.current
    if (!textarea) return

    const start = textarea.selectionStart
    const end = textarea.selectionEnd
    const selectedText = body.substring(start, end)
    const textToInsert = selectedText || defaultText

    const newBody = body.substring(0, start) + prefix + textToInsert + suffix + body.substring(end)
    updateBodyWithHistory(newBody)

    setTimeout(() => {
      textarea.focus()
      const newCursorPos = start + prefix.length + textToInsert.length
      textarea.setSelectionRange(
        selectedText ? start : start + prefix.length,
        selectedText ? newCursorPos + suffix.length : newCursorPos
      )
    }, 10)
  }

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
        toast.success(`Extracted ${uniqueEmails.length} leads`)
      }
    })
  }

  const handleAttachmentUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files
    if (!files || files.length === 0) return
    const fileNames = Array.from(files).map(f => f.name)
    setAttachments(prev => [...prev, ...fileNames])
    toast.success(`Attached ${fileNames.length} file(s)`)
  }

  const removeAttachment = (index: number) => {
    setAttachments(prev => prev.filter((_, i) => i !== index))
  }

  const handleAddEmail = (value: string) => {
    const email = value.trim().replace(',', '')
    if (!email) return
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (emailRegex.test(email) && !recipientEmails.includes(email)) {
      setRecipientEmails(prev => [...prev, email])
    } else if (!emailRegex.test(email)) {
      toast.error('Invalid email address')
    }
    setEmailInput('')
  }

  const removeRecipient = (emailToRemove: string) => {
    setRecipientEmails(prev => prev.filter(e => e !== emailToRemove))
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
      <div className="bg-white w-full rounded-2xl flex flex-col shadow-2xl overflow-hidden h-[calc(100vh-2rem)] border border-gray-100">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 shrink-0 bg-white">
          <div className="flex items-center gap-4">
            <button 
              type="button"
              onClick={() => router.push('/dashboard')} 
              className="p-1.5 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
              title="Back to Dashboard"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="text-lg font-bold text-gray-900">Compose New Email</h1>
          </div>
          <div className="flex items-center gap-3 relative">
            <input 
              type="file" 
              className="hidden" 
              ref={attachmentInputRef} 
              multiple 
              onChange={handleAttachmentUpload} 
            />
            <button 
              type="button"
              onClick={() => attachmentInputRef.current?.click()}
              className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-xl transition-colors"
              title="Attach files"
            >
              <Paperclip className="w-5 h-5" />
            </button>

            <button 
              type="button"
              onClick={() => setShowDatePicker(!showDatePicker)}
              className={`p-2 rounded-xl transition-colors ${
                startTime 
                  ? 'text-primary bg-primary/10' 
                  : 'text-gray-400 hover:text-gray-700 hover:bg-gray-100'
              }`}
              title="Schedule email send time"
            >
              <Clock className="w-5 h-5" />
            </button>
            
            <button 
              type="button"
              onClick={handleSend}
              disabled={isSubmitting}
              className={`px-6 py-2 rounded-xl font-bold text-sm shadow-md transition-all ${
                startTime 
                  ? 'bg-primary text-white hover:bg-primary/90 shadow-primary/20' 
                  : 'bg-primary text-white hover:bg-primary/90 shadow-primary/20'
              }`}
            >
              {isSubmitting ? 'Scheduling...' : (startTime ? 'Schedule Campaign' : 'Send Now')}
            </button>

            {/* Date Picker Popover */}
            {showDatePicker && (
              <div className="absolute top-12 right-0 w-72 bg-white border border-gray-100 shadow-2xl rounded-2xl p-4 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                <div className="pb-3 border-b border-gray-100">
                   <p className="text-xs font-bold text-gray-800 uppercase tracking-wider mb-2">Schedule Start Time</p>
                   <input 
                     type="datetime-local" 
                     value={startTime}
                     className="w-full text-sm outline-none text-gray-700 p-2 rounded-lg border border-gray-200 bg-gray-50 focus:bg-white focus:border-primary transition-all" 
                     onChange={(e) => setStartTime(e.target.value)}
                   />
                </div>
                <div className="pt-3 flex justify-between items-center">
                  <button 
                    type="button"
                    onClick={() => {
                      setStartTime('')
                      setShowDatePicker(false)
                    }} 
                    className="text-xs font-semibold text-gray-500 hover:text-gray-800"
                  >
                    Clear
                  </button>
                  <button 
                    type="button"
                    onClick={() => setShowDatePicker(false)} 
                    className="text-xs font-bold text-white bg-primary px-4 py-1.5 rounded-lg hover:bg-primary/90 transition-colors"
                  >
                    Set Time
                  </button>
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
              <label className="text-sm font-semibold text-gray-500 w-16">From</label>
              <div className="bg-gray-100 px-3.5 py-2 rounded-xl text-sm text-gray-800 font-medium flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                <span>{user.email}</span>
              </div>
            </div>

            {/* To */}
            <div className="flex items-start gap-4 border-b border-gray-100 pb-3">
              <label className="text-sm font-semibold text-gray-500 w-16 pt-2">To</label>
              <div className="flex-1 flex flex-wrap gap-2 items-center">
                {recipientEmails.map((email) => (
                  <span 
                    key={email} 
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-primary/10 text-primary border border-primary/20 rounded-full text-xs font-semibold"
                  >
                    <span>{email}</span>
                    <button
                      type="button"
                      onClick={() => removeRecipient(email)}
                      className="text-primary hover:text-primary/70 rounded-full p-0.5"
                      title={`Remove ${email}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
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
                  className="flex-1 min-w-[200px] outline-none text-sm text-gray-800 bg-transparent py-1" 
                  placeholder={recipientEmails.length === 0 ? "recipient@example.com (press Enter or comma)" : "Add more..."}
                />
              </div>
              <input type="file" accept=".csv" className="hidden" ref={fileInputRef} onChange={handleFileUpload} />
              <button 
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="text-primary text-xs font-bold flex items-center gap-1.5 hover:bg-primary/5 px-3 py-2 rounded-xl transition-colors border border-primary/20"
                title="Upload CSV of recipient emails"
              >
                <Upload className="w-3.5 h-3.5" /> Import CSV
              </button>
            </div>

            {/* Subject */}
            <div className="flex items-center gap-4 border-b border-gray-100 pb-3">
              <label className="text-sm font-semibold text-gray-500 w-16">Subject</label>
              <input 
                type="text" 
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="flex-1 outline-none text-sm font-medium text-gray-800 placeholder:text-gray-300 py-1"
                placeholder="Email Subject line"
              />
            </div>

            {/* Settings */}
            <div className="flex flex-wrap items-center gap-8 py-2 bg-[#F8F9FA] px-4 py-3 rounded-xl border border-gray-100">
              <div className="flex items-center gap-3">
                <label className="text-xs font-bold text-gray-700 uppercase tracking-wider">Delay between emails</label>
                <div className="flex items-center gap-1.5">
                  <input 
                    type="number" 
                    value={delay}
                    onChange={(e) => setDelay(e.target.value)}
                    className="w-20 px-2 py-1 bg-white border border-gray-200 rounded-lg outline-none text-xs font-semibold text-gray-800 text-center" 
                  />
                  <span className="text-xs text-gray-500">ms</span>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <label className="text-xs font-bold text-gray-700 uppercase tracking-wider">Hourly Limit</label>
                <input 
                  type="number"
                  value={hourlyLimit}
                  onChange={(e) => setHourlyLimit(e.target.value)}
                  className="w-20 px-2 py-1 bg-white border border-gray-200 rounded-lg outline-none text-xs font-semibold text-gray-800 text-center" 
                />
              </div>
            </div>

            {/* Attachments list if any */}
            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {attachments.map((file, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-2 px-3 py-1.5 bg-gray-100 border border-gray-200 text-gray-700 rounded-lg text-xs font-medium"
                  >
                    <FileText className="w-3.5 h-3.5 text-gray-500" />
                    <span>{file}</span>
                    <button
                      type="button"
                      onClick={() => removeAttachment(idx)}
                      className="text-gray-400 hover:text-red-500"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {/* Editor Area with Working Toolbar */}
            <div className="mt-4 border border-gray-100 rounded-2xl bg-gray-50/40 flex flex-col h-[480px] shadow-sm">
               {/* Toolbar */}
               <div className="flex items-center gap-1.5 px-4 py-2.5 border-b border-gray-100 bg-white rounded-t-2xl overflow-x-auto">
                 <button 
                   type="button"
                   onClick={handleUndo} 
                   disabled={historyIndex <= 0}
                   className="p-1.5 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-lg disabled:opacity-30 disabled:hover:bg-transparent transition-colors" 
                   title="Undo"
                 >
                   <Undo className="w-4 h-4" />
                 </button>
                 <button 
                   type="button"
                   onClick={handleRedo} 
                   disabled={historyIndex >= history.length - 1}
                   className="p-1.5 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-lg disabled:opacity-30 disabled:hover:bg-transparent transition-colors" 
                   title="Redo"
                 >
                   <Redo className="w-4 h-4" />
                 </button>
                 <div className="w-[1px] h-4 bg-gray-200 mx-1"></div>
                 <button 
                   type="button"
                   onClick={() => applyFormat('### ', '', 'Heading')}
                   className="p-1.5 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors" 
                   title="Heading"
                 >
                   <Type className="w-4 h-4" />
                 </button>
                 <div className="w-[1px] h-4 bg-gray-200 mx-1"></div>
                 <button 
                   type="button"
                   onClick={() => applyFormat('**', '**', 'bold text')}
                   className="p-1.5 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors" 
                   title="Bold"
                 >
                   <Bold className="w-4 h-4" />
                 </button>
                 <button 
                   type="button"
                   onClick={() => applyFormat('*', '*', 'italic text')}
                   className="p-1.5 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors" 
                   title="Italic"
                 >
                   <Italic className="w-4 h-4" />
                 </button>
                 <button 
                   type="button"
                   onClick={() => applyFormat('<u>', '</u>', 'underlined text')}
                   className="p-1.5 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors" 
                   title="Underline"
                 >
                   <Underline className="w-4 h-4" />
                 </button>
                 <div className="w-[1px] h-4 bg-gray-200 mx-1"></div>
                 <button 
                   type="button"
                   onClick={() => applyFormat('- ', '', 'Bullet item')}
                   className="p-1.5 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors" 
                   title="Bullet List"
                 >
                   <List className="w-4 h-4" />
                 </button>
                 <button 
                   type="button"
                   onClick={() => applyFormat('1. ', '', 'Numbered item')}
                   className="p-1.5 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors" 
                   title="Numbered List"
                 >
                   <ListOrdered className="w-4 h-4" />
                 </button>
                 <div className="w-[1px] h-4 bg-gray-200 mx-1"></div>
                 <button 
                   type="button"
                   onClick={() => applyFormat('[', '](https://example.com)', 'link text')}
                   className="p-1.5 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors" 
                   title="Insert Link"
                 >
                   <Link2 className="w-4 h-4" />
                 </button>
               </div>

               {/* Textarea */}
               <textarea 
                 ref={textareaRef}
                 value={body}
                 onChange={handleBodyChange}
                 className="flex-1 p-6 bg-transparent outline-none resize-none text-sm text-gray-800 placeholder:text-gray-400 font-normal leading-relaxed"
                 placeholder="Write your email body here... Supports markdown formatting."
               />
            </div>
            
          </div>

        </div>
      </div>
    </div>
  )
}
