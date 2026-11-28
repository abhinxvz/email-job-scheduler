'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/hooks/useAuth'
import { useQueryClient, useQuery } from '@tanstack/react-query'
import { emailAPI } from '@/lib/api'
import { Sidebar } from '@/components/Sidebar'
import { ScheduledJobs } from '@/components/ScheduledJobs'
import { SentJobs } from '@/components/SentJobs'
import {
  Search,
  Filter,
  RefreshCw,
  X,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Star,
  RotateCcw,
  Menu,
  Plus,
} from 'lucide-react'
import toast from 'react-hot-toast'

type Tab = 'scheduled' | 'sent'
type SortBy = 'time' | 'recipient' | 'subject'
type SortOrder = 'asc' | 'desc'

export default function DashboardPage() {
  const { user, loading } = useAuth()
  const router = useRouter()
  const queryClient = useQueryClient()

  const [activeTab, setActiveTab] = useState<Tab>('scheduled')
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)

  // Search state
  const [searchQuery, setSearchQuery] = useState('')

  // Filter state
  const [showFilterMenu, setShowFilterMenu] = useState(false)
  const [statusFilter, setStatusFilter] = useState('all')
  const [timeFilter, setTimeFilter] = useState('all')
  const [starredOnly, setStarredOnly] = useState(false)

  // Sort state
  const [sortBy, setSortBy] = useState<SortBy>('time')
  const [sortOrder, setSortOrder] = useState<SortOrder>('asc')

  // Live lists & real-time counts (shared cache keys with ScheduledJobs / SentJobs)
  const { data: scheduledEmails = [] } = useQuery({
    queryKey: ['scheduled-emails'],
    queryFn: emailAPI.getScheduled,
    refetchInterval: 4000,
    enabled: Boolean(user),
  })

  const { data: sentEmails = [] } = useQuery({
    queryKey: ['email-history'],
    queryFn: emailAPI.getSent,
    refetchInterval: 4000,
    enabled: Boolean(user),
  })

  const scheduledCount = Array.isArray(scheduledEmails) ? scheduledEmails.length : 0
  const sentCount = Array.isArray(sentEmails) ? sentEmails.length : 0

  const [isRefreshing, setIsRefreshing] = useState(false)
  const filterRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!loading && !user) {
      router.push('/login')
    }
  }, [user, loading, router])

  // Handle Slack OAuth callback query params
  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    const slackSuccess = params.get('slackSuccess')
    const slackError = params.get('slackError')

    if (slackSuccess) {
      toast.success('Slack alerts connected!')
      queryClient.invalidateQueries({ queryKey: ['slack-status'] })
      router.replace('/dashboard')
    } else if (slackError) {
      toast.error(`Slack connection failed: ${slackError.replace(/_/g, ' ')}`)
      router.replace('/dashboard')
    }
  }, [queryClient, router])

  // Reset sort default when switching tabs
  useEffect(() => {
    setSortOrder(activeTab === 'scheduled' ? 'asc' : 'desc')
    setStatusFilter('all')
  }, [activeTab])

  // Close filter popover on click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (filterRef.current && !filterRef.current.contains(event.target as Node)) {
        setShowFilterMenu(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const handleRefresh = async () => {
    setIsRefreshing(true)
    try {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['scheduled-emails'] }),
        queryClient.invalidateQueries({ queryKey: ['email-history'] }),
      ])
      toast.success('Emails refreshed')
    } catch {
      toast.error('Failed to refresh emails')
    } finally {
      setTimeout(() => setIsRefreshing(false), 400)
    }
  }

  const handleSortClick = (field: SortBy) => {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortBy(field)
      setSortOrder(field === 'time' && activeTab === 'sent' ? 'desc' : 'asc')
    }
  }

  const activeFiltersCount =
    (statusFilter !== 'all' ? 1 : 0) +
    (timeFilter !== 'all' ? 1 : 0) +
    (starredOnly ? 1 : 0)

  const resetFilters = () => {
    setStatusFilter('all')
    setTimeFilter('all')
    setStarredOnly(false)
  }

  if (loading || !user) {
    return (
      <div className="min-h-screen bg-[#1C1C1E] flex items-center justify-center text-white">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-4 border-primary/20 border-t-primary rounded-full animate-spin" />
          <span className="text-sm font-medium">Loading Dashboard...</span>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#1C1C1E] p-2 sm:p-4 flex">
      <div className="bg-white w-full rounded-2xl flex shadow-2xl overflow-hidden min-h-[calc(100dvh-1rem)] lg:h-[calc(100vh-2rem)] border border-gray-100">
        <Sidebar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          scheduledCount={scheduledCount}
          sentCount={sentCount}
          isOpenMobile={isSidebarOpen}
          onCloseMobile={() => setIsSidebarOpen(false)}
        />

        <main className="flex-1 min-w-0 flex flex-col bg-white overflow-hidden">
          {/* Mobile Header Bar */}
          <div className="flex lg:hidden items-center justify-between gap-2 px-4 py-3 border-b border-gray-100 bg-white">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setIsSidebarOpen(true)}
                aria-label="Open menu"
                className="p-2 rounded-xl bg-[#F8F9FA] text-gray-700 hover:bg-gray-100"
              >
                <Menu className="w-5 h-5" />
              </button>
              <span className="font-black text-base text-gray-900 truncate">Email Scheduler</span>
            </div>
            <button
              type="button"
              onClick={() => router.push('/dashboard/compose')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary text-white text-xs font-bold shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              Compose
            </button>
          </div>

          {/* Mobile Quick Tab Switcher */}
          <div className="flex lg:hidden items-center gap-2 px-4 py-2.5 border-b border-gray-100 bg-gray-50/50">
            <button
              type="button"
              onClick={() => setActiveTab('scheduled')}
              className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold transition-all ${
                activeTab === 'scheduled'
                  ? 'bg-primary text-white shadow-sm'
                  : 'bg-white text-gray-600 border border-gray-200'
              }`}
            >
              Scheduled ({scheduledCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('sent')}
              className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold transition-all ${
                activeTab === 'sent'
                  ? 'bg-primary text-white shadow-sm'
                  : 'bg-white text-gray-600 border border-gray-200'
              }`}
            >
              Sent ({sentCount})
            </button>
          </div>

          {/* Top Bar */}
          <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-gray-100 flex items-center justify-between gap-3 shrink-0 bg-white flex-wrap">
            {/* Left Section: Search and Filter */}
            <div className="flex items-center gap-2.5 sm:gap-3 flex-1 min-w-0 w-full sm:w-auto">
              {/* Search Bar */}
              <div className="relative flex-1 min-w-0 max-w-md">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search recipient, subject, or status..."
                  className="w-full bg-[#F8F9FA] pl-10 pr-9 py-2 rounded-xl text-base sm:text-sm outline-none border border-transparent focus:border-primary/20 focus:bg-white focus:ring-2 focus:ring-primary/10 transition-all placeholder:text-gray-400"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-0.5 rounded-full hover:bg-gray-200 transition-colors"
                    title="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Filter Button & Popover */}
              <div className="relative shrink-0" ref={filterRef}>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowFilterMenu(!showFilterMenu)}
                    className={`flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium border transition-all ${
                      activeFiltersCount > 0
                        ? 'bg-primary/10 border-primary/30 text-primary font-semibold'
                        : 'bg-[#F8F9FA] border-gray-100 text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                    }`}
                    title="Filter emails"
                  >
                    <Filter className="w-4 h-4" />
                    <span className="hidden sm:inline">Filter</span>
                    {activeFiltersCount > 0 && (
                      <span className="w-5 h-5 rounded-full bg-primary text-white text-[11px] font-bold flex items-center justify-center">
                        {activeFiltersCount}
                      </span>
                    )}
                  </button>

                  {activeFiltersCount > 0 && (
                    <div className="hidden md:flex items-center gap-1 text-xs text-primary font-medium bg-primary/5 px-2.5 py-1.5 rounded-xl border border-primary/10 shrink-0">
                      <span>{activeFiltersCount} Active</span>
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="hover:bg-primary/10 rounded-full p-0.5 ml-1"
                        title="Clear filters"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Filter Dropdown Menu */}
                {showFilterMenu && (
                  <div className="absolute right-0 sm:left-0 sm:right-auto mt-2 w-72 max-w-[calc(100vw-2rem)] bg-white rounded-2xl shadow-2xl border border-gray-100 p-4 z-50 animate-in fade-in slide-in-from-top-2 duration-150 space-y-4">
                    <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                      <div className="flex items-center gap-2">
                        <Filter className="w-4 h-4 text-primary" />
                        <h4 className="text-xs font-bold text-gray-800 uppercase tracking-wider">Filters</h4>
                      </div>
                      {activeFiltersCount > 0 && (
                        <button
                          type="button"
                          onClick={resetFilters}
                          className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
                        >
                          <RotateCcw className="w-3 h-3" /> Reset
                        </button>
                      )}
                    </div>

                    {/* Status Filter */}
                    <div>
                      <label className="text-[11px] font-bold text-gray-400 uppercase tracking-wider mb-1.5 block">
                        Status
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {activeTab === 'scheduled'
                          ? ['all', 'SCHEDULED', 'PROCESSING', 'RATE_LIMITED'].map((st) => (
                              <button
                                key={st}
                                type="button"
                                onClick={() => setStatusFilter(st)}
                                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                                  statusFilter === st
                                    ? 'bg-primary text-white font-semibold'
                                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                                }`}
                              >
                                {st === 'all' ? 'All' : st.replace('_', ' ')}
                              </button>
                            ))
                          : ['all', 'SENT', 'FAILED'].map((st) => (
                              <button
                                key={st}
                                type="button"
                                onClick={() => setStatusFilter(st)}
                                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                                  statusFilter === st
                                    ? 'bg-primary text-white font-semibold'
                                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                                }`}
                              >
                                {st === 'all' ? 'All' : st}
                              </button>
                            ))}
                      </div>
                    </div>

                    {/* Time Filter */}
                    <div>
                      <label className="text-[11px] font-bold text-gray-400 uppercase tracking-wider mb-1.5 block">
                        Date Range
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {(activeTab === 'scheduled'
                          ? [
                              { id: 'all', label: 'All time' },
                              { id: 'today', label: 'Today' },
                              { id: 'next24h', label: 'Next 24h' },
                              { id: 'thisWeek', label: 'Next 7 days' },
                            ]
                          : [
                              { id: 'all', label: 'All time' },
                              { id: 'today', label: 'Today' },
                              { id: 'past24h', label: 'Past 24h' },
                              { id: 'thisWeek', label: 'Past 7 days' },
                            ]
                        ).map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setTimeFilter(t.id)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                              timeFilter === t.id
                                ? 'bg-primary text-white font-semibold'
                                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                            }`}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Starred Only Toggle */}
                    <div className="pt-2 border-t border-gray-100 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Star className={`w-4 h-4 ${starredOnly ? 'fill-amber-400 text-amber-500' : 'text-gray-400'}`} />
                        <span className="text-xs font-semibold text-gray-700">Starred only</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setStarredOnly(!starredOnly)}
                        className={`w-9 h-5 rounded-full transition-colors relative flex items-center p-0.5 ${
                          starredOnly ? 'bg-primary' : 'bg-gray-200'
                        }`}
                      >
                        <div
                          className={`w-4 h-4 rounded-full bg-white transition-transform ${
                            starredOnly ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => setShowFilterMenu(false)}
                        className="w-full py-1.5 bg-gray-900 hover:bg-gray-800 text-white rounded-lg text-xs font-semibold transition-colors"
                      >
                        Apply Filters
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right Section: Sorting & Refresh */}
            <div className="flex items-center justify-between sm:justify-end gap-2 sm:gap-4 w-full sm:w-auto shrink-0">
              <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto">
                <span className="text-xs font-semibold text-gray-400 flex items-center gap-1 shrink-0">
                  <ArrowUpDown className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sort by:</span>
                </span>

                <button
                  type="button"
                  onClick={() => handleSortClick('time')}
                  className={`inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border shrink-0 ${
                    sortBy === 'time'
                      ? 'bg-primary/10 border-primary/30 text-primary'
                      : 'bg-[#F8F9FA] border-gray-100 text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  <span>Time</span>
                  {sortBy === 'time' &&
                    (sortOrder === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />)}
                </button>

                <button
                  type="button"
                  onClick={() => handleSortClick('recipient')}
                  className={`inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border shrink-0 ${
                    sortBy === 'recipient'
                      ? 'bg-primary/10 border-primary/30 text-primary'
                      : 'bg-[#F8F9FA] border-gray-100 text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  <span>Recipient</span>
                  {sortBy === 'recipient' &&
                    (sortOrder === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />)}
                </button>

                <button
                  type="button"
                  onClick={() => handleSortClick('subject')}
                  className={`inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border shrink-0 ${
                    sortBy === 'subject'
                      ? 'bg-primary/10 border-primary/30 text-primary'
                      : 'bg-[#F8F9FA] border-gray-100 text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  <span>Subject</span>
                  {sortBy === 'subject' &&
                    (sortOrder === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />)}
                </button>
              </div>

              <div className="w-px h-6 bg-gray-200 hidden sm:block" />

              <button
                type="button"
                onClick={handleRefresh}
                disabled={isRefreshing}
                className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-xl transition-all border border-transparent hover:border-gray-200 flex-shrink-0"
                title="Refresh email list"
              >
                <RefreshCw className={`w-4 h-4 sm:w-5 sm:h-5 ${isRefreshing ? 'animate-spin text-primary' : ''}`} />
              </button>
            </div>
          </div>

          {/* List Content */}
          <div className="flex-1 overflow-y-auto">
            {activeTab === 'scheduled' ? (
              <ScheduledJobs
                searchQuery={searchQuery}
                sortBy={sortBy}
                sortOrder={sortOrder}
                statusFilter={statusFilter}
                starredOnly={starredOnly}
                timeFilter={timeFilter}
              />
            ) : (
              <SentJobs
                searchQuery={searchQuery}
                sortBy={sortBy}
                sortOrder={sortOrder}
                statusFilter={statusFilter}
                starredOnly={starredOnly}
                timeFilter={timeFilter}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  )
}
