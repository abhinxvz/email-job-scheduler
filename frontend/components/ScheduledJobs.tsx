'use client'

import { useState, useEffect, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { emailAPI } from '@/lib/api'
import { Clock, Star, Inbox, SearchX } from 'lucide-react'
import { EmailDetailModal } from './EmailDetailModal'

interface ScheduledJobsProps {
  searchQuery?: string
  sortBy?: 'time' | 'recipient' | 'subject'
  sortOrder?: 'asc' | 'desc'
  statusFilter?: string
  starredOnly?: boolean
  timeFilter?: string
  onTotalCountChange?: (count: number) => void
}

export function ScheduledJobs({
  searchQuery = '',
  sortBy = 'time',
  sortOrder = 'asc',
  statusFilter = 'all',
  starredOnly = false,
  timeFilter = 'all',
  onTotalCountChange,
}: ScheduledJobsProps) {
  const [selectedJob, setSelectedJob] = useState<any | null>(null)
  const [starredIds, setStarredIds] = useState<Set<string>>(new Set())

  // Load starred state from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem('starred_scheduled_jobs')
      if (stored) {
        setStarredIds(new Set(JSON.parse(stored)))
      }
    } catch (e) {
      console.error('Failed to load starred jobs', e)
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
        localStorage.setItem('starred_scheduled_jobs', JSON.stringify(Array.from(next)))
      } catch (e) {
        console.error('Failed to save starred jobs', e)
      }
      return next
    })
  }

  const { data: jobs, isLoading } = useQuery({
    queryKey: ['scheduled-emails'],
    queryFn: emailAPI.getScheduled,
    refetchInterval: 5000,
  })

  useEffect(() => {
    if (jobs && onTotalCountChange) {
      onTotalCountChange(jobs.length)
    }
  }, [jobs, onTotalCountChange])

  // Filter and Sort Jobs
  const filteredAndSortedJobs = useMemo(() => {
    if (!jobs || !Array.isArray(jobs)) return []

    return jobs
      .filter((job: any) => {
        // Search filter
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase().trim()
          const matchesEmail = job.recipientEmail?.toLowerCase().includes(q)
          const matchesSubject = job.subject?.toLowerCase().includes(q)
          const matchesStatus = job.status?.toLowerCase().includes(q)
          if (!matchesEmail && !matchesSubject && !matchesStatus) return false
        }

        // Status filter
        if (statusFilter !== 'all') {
          const jobStatus = (job.status || 'SCHEDULED').toUpperCase()
          if (statusFilter.toUpperCase() !== jobStatus) return false
        }

        // Starred only filter
        if (starredOnly && !starredIds.has(job.id)) {
          return false
        }

        // Time filter
        if (timeFilter !== 'all' && job.scheduledFor) {
          const jobTime = new Date(job.scheduledFor).getTime()
          const now = Date.now()
          const oneDayMs = 24 * 60 * 60 * 1000

          if (timeFilter === 'today') {
            const startOfToday = new Date().setHours(0, 0, 0, 0)
            const endOfToday = new Date().setHours(23, 59, 59, 999)
            if (jobTime < startOfToday || jobTime > endOfToday) return false
          } else if (timeFilter === 'next24h') {
            if (jobTime < now || jobTime > now + oneDayMs) return false
          } else if (timeFilter === 'thisWeek') {
            if (jobTime < now || jobTime > now + 7 * oneDayMs) return false
          }
        }

        return true
      })
      .sort((a: any, b: any) => {
        let result = 0
        if (sortBy === 'time') {
          const dateA = new Date(a.scheduledFor || 0).getTime()
          const dateB = new Date(b.scheduledFor || 0).getTime()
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
  }, [jobs, searchQuery, sortBy, sortOrder, statusFilter, starredOnly, timeFilter, starredIds])

  if (isLoading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center h-[50vh] gap-3 text-gray-400">
        <div className="w-8 h-8 border-4 border-primary/20 border-t-primary rounded-full animate-spin" />
        <p className="text-xs">Loading scheduled emails...</p>
      </div>
    )
  }

  if (!jobs || jobs.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center h-[50vh] text-gray-400">
        <Inbox className="w-12 h-12 mb-4 text-gray-200" />
        <p className="text-lg font-medium text-gray-500">No scheduled emails</p>
        <p className="text-sm">Emails you schedule will appear here.</p>
      </div>
    )
  }

  if (filteredAndSortedJobs.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center h-[50vh] text-gray-400">
        <SearchX className="w-10 h-10 mb-3 text-gray-300" />
        <p className="text-base font-medium text-gray-600">No matching scheduled emails</p>
        <p className="text-xs text-gray-400 mt-1">Try clearing search query or changing active filters</p>
      </div>
    )
  }

  return (
    <div className="w-full">
      {filteredAndSortedJobs.map((job: any) => {
        const date = new Date(job.scheduledFor)
        const timeString = date.toLocaleTimeString('en-US', {
          hour: 'numeric',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        })
        const dayString = date.toLocaleDateString('en-US', { weekday: 'short' })
        const isStarred = starredIds.has(job.id)

        return (
          <div
            key={job.id}
            onClick={() => setSelectedJob(job)}
            className="flex items-center px-6 py-4 border-b border-gray-50 hover:bg-gray-50/80 transition-colors group cursor-pointer"
          >
            {/* Recipient */}
            <div className="w-48 shrink-0 flex items-center gap-2">
              <span className="text-sm font-semibold text-gray-900 truncate">
                To: {job.recipientEmail ? job.recipientEmail.split('@')[0] : 'Unknown'}
              </span>
            </div>

            {/* Badge */}
            <div className="w-44 shrink-0">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-orange-200 bg-orange-50 text-orange-600 text-[10px] font-bold">
                <Clock className="w-3 h-3" />
                {dayString} {timeString}
              </div>
            </div>

            {/* Subject and Snippet */}
            <div className="flex-1 min-w-0 flex items-center gap-2">
              <span className="text-sm font-bold text-gray-900 truncate">{job.subject || '(No Subject)'}</span>
              <span className="text-sm text-gray-400 truncate">- Scheduled via Outreach Campaign</span>
            </div>

            {/* Actions */}
            <div className="w-12 shrink-0 flex justify-end">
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
          type="scheduled"
          isStarred={starredIds.has(selectedJob.id)}
          onToggleStar={toggleStar}
          onClose={() => setSelectedJob(null)}
        />
      )}
    </div>
  )
}
