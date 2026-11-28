'use client'

import { useState, useRef, useEffect } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { useRouter } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { slackAPI } from '@/lib/api'
import { Clock, SendHorizontal, ChevronDown, LogOut, CheckCircle2, X } from 'lucide-react'

interface SidebarProps {
  activeTab: 'scheduled' | 'sent'
  setActiveTab: (tab: 'scheduled' | 'sent') => void
  scheduledCount?: number
  sentCount?: number
  isOpenMobile?: boolean
  onCloseMobile?: () => void
}

export function Sidebar({
  activeTab,
  setActiveTab,
  scheduledCount = 0,
  sentCount = 0,
  isOpenMobile = false,
  onCloseMobile,
}: SidebarProps) {
  const { user, logout } = useAuth()
  const router = useRouter()
  const [showUserMenu, setShowUserMenu] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  const { data: slackInfo } = useQuery({
    queryKey: ['slack-status'],
    queryFn: slackAPI.getStatus,
    enabled: Boolean(user),
    retry: false,
  })

  // Close menu on click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setShowUserMenu(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  if (!user) return null

  const handleConnectSlack = () => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'
    window.location.href = `${apiUrl}/v1/slack/authorize?accountId=${encodeURIComponent(user.id)}`
  }

  const sidebarContent = (
    <div className="w-64 border-r border-gray-100 flex flex-col bg-white h-full shrink-0">
      <div className="p-5 sm:p-6 pb-4 flex-1 flex flex-col overflow-y-auto">
        {/* Logo */}
        <div className="flex items-center justify-between gap-2 mb-6">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-primary text-white flex items-center justify-center font-black text-sm shadow-md shadow-primary/20">
              E
            </div>
            <h1 className="text-lg sm:text-xl font-black tracking-tight text-gray-900">Email Scheduler</h1>
          </div>
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close sidebar"
              className="lg:hidden p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* User Profile Dropdown */}
        <div className="relative mb-5" ref={menuRef}>
          <button
            type="button"
            onClick={() => setShowUserMenu(!showUserMenu)}
            className="w-full flex items-center justify-between bg-[#F8F9FA] rounded-xl p-2.5 hover:bg-gray-100 transition-all border border-gray-100/80 text-left"
          >
            <div className="flex items-center gap-3 overflow-hidden">
              {user.avatar ? (
                <img src={user.avatar} alt={user.name} className="w-8 h-8 rounded-full ring-2 ring-white shrink-0" />
              ) : (
                <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-sm shrink-0">
                  {user.name ? user.name.charAt(0).toUpperCase() : 'U'}
                </div>
              )}
              <div className="flex flex-col overflow-hidden">
                <span className="text-sm font-bold text-gray-900 truncate">{user.name || 'User'}</span>
                <span className="text-xs text-gray-500 truncate">{user.email}</span>
              </div>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-gray-400 shrink-0 transition-transform duration-200 ${
                showUserMenu ? 'rotate-180' : ''
              }`}
            />
          </button>

          {showUserMenu && (
            <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-xl shadow-xl border border-gray-100 py-1 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
              <div className="px-4 py-2 border-b border-gray-50">
                <p className="text-xs font-semibold text-gray-500">Signed in as</p>
                <p className="text-xs font-bold text-gray-800 truncate">{user.email}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowUserMenu(false)
                  logout()
                }}
                className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors font-medium text-left"
              >
                <LogOut className="w-4 h-4" />
                <span>Log out</span>
              </button>
            </div>
          )}
        </div>

        {/* Compose Button */}
        <button
          type="button"
          onClick={() => {
            onCloseMobile?.()
            router.push('/dashboard/compose')
          }}
          className="w-full py-2.5 px-4 rounded-xl bg-primary text-white font-semibold text-sm hover:bg-primary/90 shadow-md shadow-primary/20 transition-all flex items-center justify-center gap-2 mb-6"
        >
          <span>+ Compose</span>
        </button>

        {/* Navigation */}
        <div className="flex-1">
          <h2 className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2 px-2">NAVIGATION</h2>
          <nav className="space-y-1.5">
            <button
              type="button"
              onClick={() => {
                setActiveTab('scheduled')
                onCloseMobile?.()
              }}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl transition-all text-sm font-semibold ${
                activeTab === 'scheduled'
                  ? 'bg-primary/10 text-primary'
                  : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
              }`}
            >
              <div className="flex items-center gap-3">
                <Clock className={`w-4 h-4 ${activeTab === 'scheduled' ? 'text-primary' : 'text-gray-400'}`} />
                <span>Scheduled</span>
              </div>
              <span
                className={`text-xs px-2 py-0.5 rounded-full font-bold ${
                  activeTab === 'scheduled' ? 'bg-primary/20 text-primary' : 'bg-gray-100 text-gray-500'
                }`}
              >
                {scheduledCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('sent')
                onCloseMobile?.()
              }}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl transition-all text-sm font-semibold ${
                activeTab === 'sent'
                  ? 'bg-primary/10 text-primary'
                  : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
              }`}
            >
              <div className="flex items-center gap-3">
                <SendHorizontal className={`w-4 h-4 ${activeTab === 'sent' ? 'text-primary' : 'text-gray-400'}`} />
                <span>Sent</span>
              </div>
              <span
                className={`text-xs px-2 py-0.5 rounded-full font-bold ${
                  activeTab === 'sent' ? 'bg-primary/20 text-primary' : 'bg-gray-100 text-gray-500'
                }`}
              >
                {sentCount}
              </span>
            </button>
          </nav>
        </div>

        {/* Slack Alerts Integration */}
        <div className="pt-4 mt-4 border-t border-gray-100">
          <button
            type="button"
            onClick={handleConnectSlack}
            className={`w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all border ${
              slackInfo?.connected
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                : 'bg-[#4A154B] text-white border-[#4A154B] hover:opacity-95'
            }`}
            title="Connect Slack for hourly rate-limit alerts"
          >
            {slackInfo?.connected ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Slack Alerts Connected</span>
              </>
            ) : (
              <>
                <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-current shrink-0" aria-hidden="true">
                  <path d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zm1.271 0a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313zM8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zm0 1.271a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312zm10.122 2.52a2.528 2.528 0 0 1 2.522-2.52 2.528 2.528 0 0 1 2.521 2.52 2.528 2.528 0 0 1-2.521 2.522h-2.522V8.833zm-1.268 0a2.528 2.528 0 0 1-2.523 2.522 2.528 2.528 0 0 1-2.52-2.522V2.52A2.528 2.528 0 0 1 17.688 0a2.528 2.528 0 0 1 2.523 2.522v6.312zM15.166 18.96a2.528 2.528 0 0 1 2.522 2.521 2.528 2.528 0 0 1-2.522 2.521 2.528 2.528 0 0 1-2.523-2.521v-2.521h2.523zm0-1.268a2.528 2.528 0 0 1-2.522-2.523 2.528 2.528 0 0 1 2.522-2.52h6.312a2.528 2.528 0 0 1 2.522 2.52 2.528 2.528 0 0 1-2.522 2.523h-6.312z" />
                </svg>
                <span>Connect Slack</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <>
      {/* Desktop sidebar */}
      <div className="hidden lg:block h-full shrink-0">{sidebarContent}</div>

      {/* Mobile slide-over drawer */}
      {isOpenMobile && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  )
}
