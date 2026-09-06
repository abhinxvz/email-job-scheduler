'use client'

import { useState, useRef, useEffect } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { useRouter } from 'next/navigation'
import { Clock, SendHorizontal, ChevronDown, LogOut, Mail, User } from 'lucide-react'

interface SidebarProps {
  activeTab: 'scheduled' | 'sent'
  setActiveTab: (tab: 'scheduled' | 'sent') => void
  scheduledCount?: number
  sentCount?: number
}

export function Sidebar({ activeTab, setActiveTab, scheduledCount = 0, sentCount = 0 }: SidebarProps) {
  const { user, logout } = useAuth()
  const router = useRouter()
  const [showUserMenu, setShowUserMenu] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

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

  return (
    <div className="w-64 border-r border-gray-100 flex flex-col bg-white h-full shrink-0">
      <div className="p-6 pb-4 flex-1 flex flex-col">
        {/* Logo */}
        <div className="flex items-center gap-2 mb-6">
          <div className="w-8 h-8 rounded-lg bg-primary text-white flex items-center justify-center font-black text-sm shadow-md shadow-primary/20">
            E
          </div>
          <h1 className="text-xl font-black tracking-tight text-gray-900">Email Scheduler</h1>
        </div>
        
        {/* User Profile Dropdown */}
        <div className="relative mb-6" ref={menuRef}>
          <button
            type="button"
            onClick={() => setShowUserMenu(!showUserMenu)}
            className="w-full flex items-center justify-between bg-[#F8F9FA] rounded-xl p-2.5 hover:bg-gray-100 transition-all border border-gray-100/80 text-left"
          >
            <div className="flex items-center gap-3 overflow-hidden">
              {user.avatar ? (
                <img src={user.avatar} alt={user.name} className="w-8 h-8 rounded-full ring-2 ring-white" />
              ) : (
                <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-sm">
                  {user.name ? user.name.charAt(0).toUpperCase() : 'U'}
                </div>
              )}
              <div className="flex flex-col overflow-hidden">
                <span className="text-sm font-bold text-gray-900 truncate">{user.name || 'User'}</span>
                <span className="text-xs text-gray-500 truncate">{user.email}</span>
              </div>
            </div>
            <ChevronDown className={`w-4 h-4 text-gray-400 shrink-0 transition-transform duration-200 ${showUserMenu ? 'rotate-180' : ''}`} />
          </button>

          {/* User Menu Popup */}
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
          onClick={() => router.push('/dashboard/compose')}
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
              onClick={() => setActiveTab('scheduled')}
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
              <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${
                activeTab === 'scheduled' ? 'bg-primary/20 text-primary' : 'bg-gray-100 text-gray-500'
              }`}>
                {scheduledCount}
              </span>
            </button>
            
            <button
              type="button"
              onClick={() => setActiveTab('sent')}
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
              <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${
                activeTab === 'sent' ? 'bg-primary/20 text-primary' : 'bg-gray-100 text-gray-500'
              }`}>
                {sentCount}
              </span>
            </button>
          </nav>
        </div>
      </div>
    </div>
  )
}
