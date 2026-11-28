'use client'

import { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/hooks/useAuth'
import { emailAPI } from '@/lib/api'
import toast from 'react-hot-toast'
import Papa from 'papaparse'
import {
  ArrowLeft,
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
  Eye,
  Edit3,
} from 'lucide-react'

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function ComposePage() {
  const router = useRouter()
  const { user, loading } = useAuth()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [history, setHistory] = useState<string[]>([''])
  const [historyIndex, setHistoryIndex] = useState(0)
  const [previewMode, setPreviewMode] = useState(false)

  const [recipientEmails, setRecipientEmails] = useState<string[]>([])
  const [emailInput, setEmailInput] = useState('')
  const [delay, setDelay] = useState('2000')
  const [hourlyLimit, setHourlyLimit] = useState('200')
  const [isSubmitting, setIsSubmitting] = useState(false)

  // "Send Later" popover
  const [showDatePicker, setShowDatePicker] = useState(false)
  const [startTime, setStartTime] = useState('')

  useEffect(() => {
    if (!loading && !user) {
      router.push('/login')
    }
  }, [loading, user, router])

  if (loading || !user) {
    return (
      <div className="min-h-screen bg-[#1C1C1E] flex items-center justify-center text-white">
        <div className="w-8 h-8 border-4 border-primary/20 border-t-primary rounded-full animate-spin" />
      </div>
    )
  }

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
              if (typeof cell === 'string' && EMAIL_REGEX.test(cell.trim())) {
                emails.push(cell.trim())
              }
            })
          } else if (row && typeof row === 'object') {
            Object.values(row).forEach((value: any) => {
              if (typeof value === 'string' && EMAIL_REGEX.test(value.trim())) {
                emails.push(value.trim())
              }
            })
          }
        })
        const uniqueEmails = Array.from(new Set([...recipientEmails, ...emails]))
        const addedCount = uniqueEmails.length - recipientEmails.length
        setRecipientEmails(uniqueEmails)
        toast.success(`Loaded ${uniqueEmails.length} lead(s) (${addedCount} new)`)
      },
      error: () => {
        toast.error('Failed to parse CSV file')
      },
    })
  }

  const handleAddEmail = (value: string, silentInvalid = false) => {
    const email = value.trim().replace(/,$/, '')
    if (!email) {
      setEmailInput('')
      return
    }
    if (EMAIL_REGEX.test(email)) {
      if (!recipientEmails.includes(email)) {
        setRecipientEmails((prev) => [...prev, email])
      }
      setEmailInput('')
    } else if (!silentInvalid) {
      toast.error('Invalid email address')
    }
  }

  const removeRecipient = (emailToRemove: string) => {
    setRecipientEmails((prev) => prev.filter((e) => e !== emailToRemove))
  }

  const handleSend = async () => {
    const currentEmails = [...recipientEmails]

    const pendingEmail = emailInput.trim().replace(/,$/, '')
    if (pendingEmail) {
      if (!EMAIL_REGEX.test(pendingEmail)) {
        toast.error(`Invalid recipient email: ${pendingEmail}`)
        return
      }
      if (!currentEmails.includes(pendingEmail)) {
        currentEmails.push(pendingEmail)
        setRecipientEmails(currentEmails)
      }
      setEmailInput('')
    }

    if (!subject.trim() || !body.trim() || currentEmails.length === 0) {
      toast.error('Subject, body, and at least one recipient are required')
      return
    }

    const parsedDelay = parseInt(delay, 10)
    const parsedLimit = parseInt(hourlyLimit, 10)

    setIsSubmitting(true)
    try {
      await emailAPI.schedule({
        recipientEmails: currentEmails,
        subject: subject.trim(),
        body,
        startTime: startTime ? new Date(startTime).toISOString() : new Date().toISOString(),
        delayBetweenEmails: Number.isFinite(parsedDelay) && parsedDelay >= 0 ? parsedDelay : 2000,
        hourlyLimit: Number.isFinite(parsedLimit) && parsedLimit >= 1 ? parsedLimit : 200,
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
    <div className="min-h-screen bg-[#1C1C1E] p-2 sm:p-4 flex">
      <div className="bg-white w-full rounded-2xl flex flex-col shadow-2xl overflow-hidden min-h-[calc(100dvh-1rem)] lg:h-[calc(100vh-2rem)] border border-gray-100">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-gray-100 shrink-0 bg-white">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => router.push('/dashboard')}
              className="p-1.5 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
              title="Back to Dashboard"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="text-base sm:text-lg font-bold text-gray-900">Compose New Email</h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 relative">
            <button
              type="button"
              onClick={() => setShowDatePicker(!showDatePicker)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors border ${
                startTime
                  ? 'text-primary bg-primary/10 border-primary/20'
                  : 'text-gray-600 bg-gray-50 border-gray-200 hover:bg-gray-100'
              }`}
              title="Schedule email send time"
            >
              <Clock className="w-4 h-4" />
              <span className="hidden sm:inline">{startTime ? 'Scheduled' : 'Schedule'}</span>
            </button>

            <button
              type="button"
              onClick={handleSend}
              disabled={isSubmitting}
              className="px-4 sm:px-6 py-2 rounded-xl font-bold text-xs sm:text-sm shadow-md transition-all bg-primary text-white hover:bg-primary/90 shadow-primary/20 disabled:opacity-50"
            >
              {isSubmitting ? 'Scheduling...' : startTime ? 'Schedule Campaign' : 'Send Now'}
            </button>

            {/* Date Picker Popover */}
            {showDatePicker && (
              <div className="absolute top-12 right-0 w-72 max-w-[calc(100vw-2rem)] bg-white border border-gray-100 shadow-2xl rounded-2xl p-4 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                <div className="pb-3 border-b border-gray-100">
                  <p className="text-xs font-bold text-gray-800 uppercase tracking-wider mb-2">
                    Schedule Start Time
                  </p>
                  <input
                    type="datetime-local"
                    value={startTime}
                    className="w-full text-base sm:text-sm outline-none text-gray-700 p-2 rounded-lg border border-gray-200 bg-gray-50 focus:bg-white focus:border-primary transition-all"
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
        <div className="flex-1 overflow-auto p-4 sm:p-8 max-w-4xl mx-auto w-full">
          <div className="space-y-5 sm:space-y-6">
            {/* From */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
              <label className="text-sm font-semibold text-gray-500 sm:w-16">From</label>
              <div className="bg-gray-100 px-3.5 py-2 rounded-xl text-sm text-gray-800 font-medium flex items-center gap-2 min-w-0">
                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                <span className="truncate">{user.email}</span>
              </div>
            </div>

            {/* To */}
            <div className="flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-4 border-b border-gray-100 pb-3">
              <label className="text-sm font-semibold text-gray-500 sm:w-16 sm:pt-2">To</label>
              <div className="flex-1 flex flex-wrap gap-2 items-center min-w-0">
                {recipientEmails.map((email) => (
                  <span
                    key={email}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-primary/10 text-primary border border-primary/20 rounded-full text-xs font-semibold max-w-full"
                  >
                    <span className="truncate">{email}</span>
                    <button
                      type="button"
                      onClick={() => removeRecipient(email)}
                      className="text-primary hover:text-primary/70 rounded-full p-0.5 shrink-0"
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
                      setRecipientEmails((prev) => prev.slice(0, -1))
                    }
                  }}
                  onBlur={() => handleAddEmail(emailInput, true)}
                  className="flex-1 min-w-[160px] outline-none text-base sm:text-sm text-gray-800 bg-transparent py-1"
                  placeholder={recipientEmails.length === 0 ? 'recipient@example.com (Enter or comma)' : 'Add more...'}
                />
              </div>
              <input type="file" accept=".csv,.txt" className="hidden" ref={fileInputRef} onChange={handleFileUpload} />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="self-start text-primary text-xs font-bold flex items-center gap-1.5 hover:bg-primary/5 px-3 py-2 rounded-xl transition-colors border border-primary/20 shrink-0"
                title="Upload CSV of recipient emails"
              >
                <Upload className="w-3.5 h-3.5" /> Import CSV
              </button>
            </div>

            {/* Subject */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 border-b border-gray-100 pb-3">
              <label className="text-sm font-semibold text-gray-500 sm:w-16">Subject</label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="flex-1 outline-none text-base sm:text-sm font-medium text-gray-800 placeholder:text-gray-300 py-1"
                placeholder="Email Subject line"
              />
            </div>

            {/* Settings */}
            <div className="flex flex-wrap items-center gap-4 sm:gap-8 bg-[#F8F9FA] px-4 py-3 rounded-xl border border-gray-100">
              <div className="flex items-center gap-3">
                <label className="text-xs font-bold text-gray-700 uppercase tracking-wider">Delay between emails</label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0}
                    value={delay}
                    onChange={(e) => setDelay(e.target.value)}
                    className="w-20 px-2 py-1 bg-white border border-gray-200 rounded-lg outline-none text-base sm:text-xs font-semibold text-gray-800 text-center"
                  />
                  <span className="text-xs text-gray-500">ms</span>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <label className="text-xs font-bold text-gray-700 uppercase tracking-wider">Hourly Limit</label>
                <input
                  type="number"
                  min={1}
                  value={hourlyLimit}
                  onChange={(e) => setHourlyLimit(e.target.value)}
                  className="w-20 px-2 py-1 bg-white border border-gray-200 rounded-lg outline-none text-base sm:text-xs font-semibold text-gray-800 text-center"
                />
              </div>
            </div>

            {/* Editor Area with Working Toolbar & Preview */}
            <div className="mt-4 border border-gray-100 rounded-2xl bg-gray-50/40 flex flex-col min-h-[340px] sm:h-[460px] shadow-sm">
              {/* Toolbar */}
              <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 border-b border-gray-100 bg-white rounded-t-2xl overflow-x-auto">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={historyIndex <= 0 || previewMode}
                    className="p-1.5 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-lg disabled:opacity-30 transition-colors"
                    title="Undo"
                  >
                    <Undo className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleRedo}
                    disabled={historyIndex >= history.length - 1 || previewMode}
                    className="p-1.5 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-lg disabled:opacity-30 transition-colors"
                    title="Redo"
                  >
                    <Redo className="w-4 h-4" />
                  </button>
                  <div className="w-[1px] h-4 bg-gray-200 mx-1" />
                  <button
                    type="button"
                    disabled={previewMode}
                    onClick={() => applyFormat('### ', '', 'Heading')}
                    className="p-1.5 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-lg disabled:opacity-30 transition-colors"
                    title="Heading"
                  >
                    <Type className="w-4 h-4" />
                  </button>
                  <div className="w-[1px] h-4 bg-gray-200 mx-1" />
                  <button
                    type="button"
                    disabled={previewMode}
                    onClick={() => applyFormat('**', '**', 'bold text')}
                    className="p-1.5 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-lg disabled:opacity-30 transition-colors"
                    title="Bold"
                  >
                    <Bold className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={previewMode}
                    onClick={() => applyFormat('*', '*', 'italic text')}
                    className="p-1.5 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-lg disabled:opacity-30 transition-colors"
                    title="Italic"
                  >
                    <Italic className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={previewMode}
                    onClick={() => applyFormat('<u>', '</u>', 'underlined text')}
                    className="p-1.5 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-lg disabled:opacity-30 transition-colors"
                    title="Underline"
                  >
                    <Underline className="w-4 h-4" />
                  </button>
                  <div className="w-[1px] h-4 bg-gray-200 mx-1" />
                  <button
                    type="button"
                    disabled={previewMode}
                    onClick={() => applyFormat('- ', '', 'Bullet item')}
                    className="p-1.5 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-lg disabled:opacity-30 transition-colors"
                    title="Bullet List"
                  >
                    <List className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={previewMode}
                    onClick={() => applyFormat('1. ', '', 'Numbered item')}
                    className="p-1.5 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-lg disabled:opacity-30 transition-colors"
                    title="Numbered List"
                  >
                    <ListOrdered className="w-4 h-4" />
                  </button>
                  <div className="w-[1px] h-4 bg-gray-200 mx-1" />
                  <button
                    type="button"
                    disabled={previewMode}
                    onClick={() => applyFormat('[', '](https://example.com)', 'link text')}
                    className="p-1.5 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-lg disabled:opacity-30 transition-colors"
                    title="Insert Link"
                  >
                    <Link2 className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setPreviewMode((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold shrink-0 transition-colors ${
                    previewMode ? 'bg-primary/10 text-primary' : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  {previewMode ? (
                    <>
                      <Edit3 className="w-3.5 h-3.5" />
                      Write
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      Preview
                    </>
                  )}
                </button>
              </div>

              {previewMode ? (
                <div className="flex-1 p-4 sm:p-6 overflow-y-auto text-sm text-gray-800 whitespace-pre-wrap leading-relaxed bg-white rounded-b-2xl">
                  {body || <span className="text-gray-400">Nothing to preview yet...</span>}
                </div>
              ) : (
                <textarea
                  ref={textareaRef}
                  value={body}
                  onChange={handleBodyChange}
                  className="flex-1 p-4 sm:p-6 bg-transparent outline-none resize-none text-base sm:text-sm text-gray-800 placeholder:text-gray-400 font-normal leading-relaxed"
                  placeholder="Write your email body here... Supports markdown formatting."
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
