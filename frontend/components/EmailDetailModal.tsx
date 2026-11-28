'use client'

import { motion, AnimatePresence } from 'framer-motion'
import { X, Mail, Clock, CheckCircle2, AlertCircle, Copy, Check, Star, Trash2, ShieldAlert } from 'lucide-react'
import { useState } from 'react'
import toast from 'react-hot-toast'
import { emailAPI } from '@/lib/api'
import { useQueryClient } from '@tanstack/react-query'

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
  const [cancelling, setCancelling] = useState(false)
  const queryClient = useQueryClient()

  if (!job) return null

  const handleCopyEmail = () => {
    navigator.clipboard.writeText(job.recipientEmail)
    setCopied(true)
    toast.success('Recipient email copied!')
    setTimeout(() => setCopied(false), 2000)
  }

  const handleCancel = async () => {
    if (!confirm('Cancel this scheduled email?')) return
    setCancelling(true)
    try {
      await emailAPI.cancel(job.id)
      toast.success('Scheduled email cancelled')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['scheduled-emails'] }),
        queryClient.invalidateQueries({ queryKey: ['email-history'] }),
      ])
      onClose()
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to cancel email')
    } finally {
      setCancelling(false)
    }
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
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/40 backdrop-blur-sm">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          className="bg-white rounded-2xl shadow-2xl border border-gray-100 w-full max-w-2xl overflow-hidden flex flex-col max-h-[90dvh]"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-gray-100 bg-gray-50/50">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Mail className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-bold text-gray-900">Email Details</h3>
                <p className="text-xs text-gray-500 truncate">ID: {job.id}</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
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
                aria-label="Close details"
                className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Content */}
          <div className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
            {/* Status & Timing */}
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-gray-50 border border-gray-100">
              <div className="flex items-center gap-2 min-w-0">
                <Clock className="w-4 h-4 text-gray-500 shrink-0" />
                <span className="text-xs font-semibold text-gray-600">
                  {type === 'scheduled' ? 'Scheduled for:' : 'Delivered at:'}
                </span>
                <span className="text-xs font-bold text-gray-900">{formattedDate}</span>
              </div>

              <div>
                {type === 'scheduled' ? (
                  job.status === 'RATE_LIMITED' ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                      <ShieldAlert className="w-3 h-3" />
                      RATE LIMITED
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-orange-50 text-orange-700 border border-orange-200">
                      <Clock className="w-3 h-3" />
                      {job.status || 'SCHEDULED'}
                    </span>
                  )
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

            {/* Recipient & Sender */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">To</span>
                <div className="flex items-center justify-between gap-2 p-3 rounded-lg border border-gray-100 bg-white">
                  <span className="text-sm font-semibold text-gray-900 truncate">{job.recipientEmail}</span>
                  <button
                    type="button"
                    onClick={handleCopyEmail}
                    className="flex items-center gap-1 text-xs font-medium text-gray-500 hover:text-primary transition-colors px-2 py-1 rounded bg-gray-50 hover:bg-gray-100 shrink-0"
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

              <div className="space-y-1">
                <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">From</span>
                <div className="p-3 rounded-lg border border-gray-100 bg-white text-sm font-medium text-gray-700 truncate">
                  {job.senderEmail || 'Default Sender'}
                </div>
              </div>
            </div>

            {/* Subject */}
            <div className="space-y-1">
              <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">Subject</span>
              <div className="p-3 rounded-lg border border-gray-100 bg-white text-sm font-semibold text-gray-900">
                {job.subject || '(No Subject)'}
              </div>
            </div>

            {/* Message Body */}
            <div className="space-y-1">
              <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">Message Body</span>
              <div className="p-4 rounded-xl border border-gray-100 bg-white text-sm text-gray-800 whitespace-pre-wrap leading-relaxed max-h-60 overflow-y-auto">
                {job.body || 'No message body stored.'}
              </div>
            </div>

            {/* Metadata & Errors */}
            <div className="space-y-1">
              <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">Campaign Details</span>
              <div className="p-4 rounded-xl border border-gray-100 bg-gray-50/50 text-xs text-gray-600 space-y-2">
                <div className="flex justify-between gap-2">
                  <span className="text-gray-500">Transport:</span>
                  <span className="font-medium text-gray-800">BullMQ / SMTP Engine</span>
                </div>
                {job.createdAt && (
                  <div className="flex justify-between gap-2">
                    <span className="text-gray-500">Created:</span>
                    <span className="font-medium text-gray-800">
                      {new Date(job.createdAt).toLocaleString()}
                    </span>
                  </div>
                )}
                {job.errorMessage && (
                  <div className="pt-2 border-t border-gray-200">
                    <span className="text-rose-600 font-semibold">Error Message:</span>
                    <p className="text-rose-700 mt-1 break-words">{job.errorMessage}</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="px-4 sm:px-6 py-3 border-t border-gray-100 bg-gray-50 flex flex-wrap items-center justify-between gap-2">
            {type === 'scheduled' ? (
              <button
                type="button"
                onClick={handleCancel}
                disabled={cancelling}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {cancelling ? 'Cancelling...' : 'Cancel Scheduled Email'}
              </button>
            ) : (
              <span />
            )}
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
