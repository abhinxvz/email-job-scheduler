'use client'

import { useState, useEffect, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { emailAPI } from '@/lib/api'
import { Star, Inbox, CheckCircle2, AlertCircle, SearchX } from 'lucide-react'
import { EmailDetailModal } from './EmailDetailModal'

interface SentJobsProps {
  searchQuery?: string
  sortBy?: 'time' | 'recipient' | 'subject'
  sortOrder?: 'asc' | 'desc'
  statusFilter?: string
  starredOnly?: boolean
  timeFilter?: string
  onTotalCountChange?: (count: number) => void
}

export function SentJobs({
  searchQuery = '',
  sortBy = 'time',
  sortOrder = 'desc',
  statusFilter = 'all',
  starredOnly = false,
  timeFilter = 'all',
  onTotalCountChange,
}: SentJobsProps) {
  const [selectedJob, setSelectedJob] = useState<any | null>(null)
  const [starredIds, setStarredIds] = useState<Set<string>>(new Set())

  useEffect(() => {
    try {
      const stored = localStorage.getItem('starred_sent_jobs')
      if (stored) {
        setStarredIds(new Set(JSON.parse(stored)))
      }
    } catch (e) {
      console.error('Failed to load starred sent jobs', e)
    }
  }, [])

  const toggleStar = (id: string) => {
    setStarredIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      try {
        localStorage.setItem('starred_sent_jobs', JSON.stringify(Array.from(next)))
      } catch (e) {
        console.error('Failed to save starred sent jobs', e)
      }
      return next
    })
  }

  const { data: history, isLoading } = useQuery({
    queryKey: ['email-history'],
    queryFn: emailAPI.getSent,
    refetchInterval: 4000,
  })

  useEffect(() => {
    if (history && onTotalCountChange) {
      onTotalCountChange(history.length)
    }
  }, [history, onTotalCountChange])

  const filteredAndSortedJobs = useMemo(() => {
    if (!history || !Array.isArray(history)) return []

    return history
      .filter((job: any) => {
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase().trim()
          const matchesEmail = job.recipientEmail?.toLowerCase().includes(q)
          const matchesSubject = job.subject?.toLowerCase().includes(q)
          const matchesStatus = job.status?.toLowerCase().includes(q)
          if (!matchesEmail && !matchesSubject && !matchesStatus) return false
        }

        if (statusFilter !== 'all') {
          const jobStatus = (job.status || 'SENT').toUpperCase()
          if (statusFilter.toUpperCase() !== jobStatus) return false
        }

        if (starredOnly && !starredIds.has(job.id)) {
          return false
        }

        if (timeFilter !== 'all' && job.sentAt) {
          const jobTime = new Date(job.sentAt).getTime()
          const now = Date.now()
          const oneDayMs = 24 * 60 * 60 * 1000

          if (timeFilter === 'today') {
            const startOfToday = new Date().setHours(0, 0, 0, 0)
            const endOfToday = new Date().setHours(23, 59, 59, 999)
            if (jobTime < startOfToday || jobTime > endOfToday) return false
          } else if (timeFilter === 'past24h') {
            if (jobTime > now || jobTime < now - oneDayMs) return false
          } else if (timeFilter === 'thisWeek') {
            if (jobTime > now || jobTime < now - 7 * oneDayMs) return false
          }
        }

        return true
      })
      .sort((a: any, b: any) => {
        let result = 0
        if (sortBy === 'time') {
          const dateA = new Date(a.sentAt || 0).getTime()
          const dateB = new Date(b.sentAt || 0).getTime()
          result = dateA - dateB
        } else if (sortBy === 'recipient') {
          const recA = (a.recipientEmail || '').toLowerCase()
          const recB = (b.recipientEmail || '').toLowerCase()
          result = recA.localeCompare(recB)
        } else if (sortBy === 'subject') {
          const subA = (a.subject || '').toLowerCase()
          const subB = (b.subject || '').toLowerCase()
          result = subA.localeCompare(subB)
        }
        return sortOrder === 'asc' ? result : -result
      })
  }, [history, searchQuery, sortBy, sortOrder, statusFilter, starredOnly, timeFilter, starredIds])

  if (isLoading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center h-[50vh] gap-3 text-gray-400">
        <div className="w-8 h-8 border-4 border-primary/20 border-t-primary rounded-full animate-spin" />
        <p className="text-xs">Loading sent emails...</p>
      </div>
    )
  }

  if (!history || history.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center h-[50vh] px-4 text-center text-gray-400">
        <Inbox className="w-12 h-12 mb-4 text-gray-200" />
        <p className="text-lg font-medium text-gray-500">No sent emails</p>
        <p className="text-sm">Emails that have been successfully delivered will appear here.</p>
      </div>
    )
  }

  if (filteredAndSortedJobs.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center h-[50vh] px-4 text-center text-gray-400">
        <SearchX className="w-10 h-10 mb-3 text-gray-300" />
        <p className="text-base font-medium text-gray-600">No matching sent emails</p>
        <p className="text-xs text-gray-400 mt-1">Try clearing search query or changing active filters</p>
      </div>
    )
  }

  return (
    <div className="w-full">
      {filteredAndSortedJobs.map((job: any) => {
        const isStarred = starredIds.has(job.id)
        const isFailed = job.status === 'FAILED'

        return (
          <div
            key={job.id}
            onClick={() => setSelectedJob(job)}
            className="flex flex-col md:flex-row md:items-center gap-2 md:gap-4 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-gray-50 hover:bg-gray-50/80 transition-colors group cursor-pointer"
          >
            {/* Recipient + Mobile Star */}
            <div className="flex items-center justify-between gap-2 md:w-48 shrink-0">
              <span className="text-sm font-semibold text-gray-900 truncate">
                To: {job.recipientEmail || 'Unknown'}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  toggleStar(job.id)
                }}
                className={`md:hidden p-1 rounded transition-colors ${
                  isStarred ? 'text-amber-500' : 'text-gray-300 hover:text-amber-500'
                }`}
                title={isStarred ? 'Unstar' : 'Star email'}
              >
                <Star className={`w-4 h-4 ${isStarred ? 'fill-amber-400' : ''}`} />
              </button>
            </div>

            {/* Badge */}
            <div className="md:w-36 shrink-0">
              {isFailed ? (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-red-200 bg-red-50 text-red-600 text-[10px] font-bold">
                  <AlertCircle className="w-3 h-3" />
                  Failed
                </div>
              ) : (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-emerald-200 bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                  Sent
                </div>
              )}
            </div>

            {/* Subject and Snippet */}
            <div className="flex-1 min-w-0 flex items-center gap-2">
              <span className="text-sm font-bold text-gray-900 truncate">{job.subject || '(No Subject)'}</span>
              <span className="hidden sm:inline text-sm text-gray-400 truncate">
                {isFailed
                  ? `- Delivery failed: ${job.errorMessage || 'Error sending'}`
                  : job.body
                  ? `- ${job.body.replace(/\s+/g, ' ').slice(0, 75)}`
                  : '- Delivered successfully'}
              </span>
            </div>

            {/* Desktop Star Action */}
            <div className="hidden md:flex w-10 shrink-0 justify-end">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  toggleStar(job.id)
                }}
                className={`p-1 rounded transition-colors ${
                  isStarred
                    ? 'text-amber-500 opacity-100'
                    : 'text-gray-300 hover:text-amber-500 opacity-0 group-hover:opacity-100'
                }`}
                title={isStarred ? 'Unstar' : 'Star email'}
              >
                <Star className={`w-4 h-4 ${isStarred ? 'fill-amber-400' : ''}`} />
              </button>
            </div>
          </div>
        )
      })}

      {/* Email Detail Modal */}
      {selectedJob && (
        <EmailDetailModal
          job={selectedJob}
          type="sent"
          isStarred={starredIds.has(selectedJob.id)}
          onToggleStar={toggleStar}
          onClose={() => setSelectedJob(null)}
        />
      )}
    </div>
  )
}
