'use client'

import { motion, AnimatePresence } from 'framer-motion'
import { X, Mail, Clock, CheckCircle2, AlertCircle, Copy, Check, Star } from 'lucide-react'
import { useState } from 'react'
import toast from 'react-hot-toast'

interface EmailDetailModalProps {
  job: any | null
  type: 'scheduled' | 'sent'
  onClose: () => void
  isStarred?: boolean
  onToggleStar?: (id: string) => void
}

export function EmailDetailModal({
  job,
  type,
  onClose,
  isStarred = false,
  onToggleStar,
}: EmailDetailModalProps) {
  const [copied, setCopied] = useState(false)

  if (!job) return null

  const handleCopyEmail = () => {
    navigator.clipboard.writeText(job.recipientEmail)
    setCopied(true)
    toast.success('Recipient email copied!')
    setTimeout(() => setCopied(false), 2000)
  }

  const timeValue = type === 'scheduled' ? job.scheduledFor : job.sentAt
  const formattedDate = timeValue
    ? new Date(timeValue).toLocaleString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      })
    : 'N/A'

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          className="bg-white rounded-2xl shadow-2xl border border-gray-100 w-full max-w-2xl overflow-hidden flex flex-col max-h-[85vh]"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-gray-50/50">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                <Mail className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-base font-bold text-gray-900">Email Details</h3>
                <p className="text-xs text-gray-500">ID: {job.id}</p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {onToggleStar && (
                <button
                  type="button"
                  onClick={() => onToggleStar(job.id)}
                  title={isStarred ? 'Unstar email' : 'Star email'}
                  className={`p-2 rounded-lg transition-colors ${
                    isStarred
                      ? 'text-amber-500 hover:bg-amber-50'
                      : 'text-gray-400 hover:text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  <Star className={`w-4 h-4 ${isStarred ? 'fill-amber-400' : ''}`} />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Content */}
          <div className="p-6 space-y-4 overflow-y-auto flex-1">
            {/* Status & Timing */}
            <div className="flex items-center justify-between p-3 rounded-xl bg-gray-50 border border-gray-100">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-gray-500" />
                <span className="text-xs font-semibold text-gray-600">
                  {type === 'scheduled' ? 'Scheduled for:' : 'Delivered at:'}
                </span>
                <span className="text-xs font-bold text-gray-900">{formattedDate}</span>
              </div>

              <div>
                {type === 'scheduled' ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-orange-50 text-orange-700 border border-orange-200">
                    <Clock className="w-3 h-3" />
                    {job.status || 'SCHEDULED'}
                  </span>
                ) : job.status === 'SENT' ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <CheckCircle2 className="w-3 h-3" />
                    DELIVERED
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                    <AlertCircle className="w-3 h-3" />
                    FAILED
                  </span>
                )}
              </div>
            </div>

            {/* Recipient */}
            <div className="space-y-1">
              <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">To</span>
              <div className="flex items-center justify-between p-3 rounded-lg border border-gray-100 bg-white">
                <span className="text-sm font-semibold text-gray-900">{job.recipientEmail}</span>
                <button
                  type="button"
                  onClick={handleCopyEmail}
                  className="flex items-center gap-1 text-xs font-medium text-gray-500 hover:text-primary transition-colors px-2 py-1 rounded bg-gray-50 hover:bg-gray-100"
                >
                  {copied ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-600" />
                      <span className="text-emerald-600">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Subject */}
            <div className="space-y-1">
              <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">Subject</span>
              <div className="p-3 rounded-lg border border-gray-100 bg-white text-sm font-semibold text-gray-900">
                {job.subject}
              </div>
            </div>

            {/* Message Snippet or Note */}
            <div className="space-y-1">
              <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">Campaign Details</span>
              <div className="p-4 rounded-xl border border-gray-100 bg-gray-50/50 text-xs text-gray-600 space-y-2">
                <div className="flex justify-between">
                  <span className="text-gray-500">Service:</span>
                  <span className="font-medium text-gray-800">Ethereal / Outreach Engine</span>
                </div>
                {job.createdAt && (
                  <div className="flex justify-between">
                    <span className="text-gray-500">Created:</span>
                    <span className="font-medium text-gray-800">
                      {new Date(job.createdAt).toLocaleString()}
                    </span>
                  </div>
                )}
                {job.errorMessage && (
                  <div className="pt-2 border-t border-gray-200">
                    <span className="text-rose-600 font-semibold">Error Message:</span>
                    <p className="text-rose-700 mt-1">{job.errorMessage}</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="px-6 py-3 border-t border-gray-100 bg-gray-50 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-gray-900 hover:bg-gray-800 text-white rounded-lg text-xs font-semibold transition-colors"
            >
              Close
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  )
}
