'use client'

import { useAuth } from '@/hooks/useAuth'
import { useRouter } from 'next/navigation'
import { Clock, SendHorizontal, ChevronDown } from 'lucide-react'

interface SidebarProps {
  activeTab: 'scheduled' | 'sent'
  setActiveTab: (tab: 'scheduled' | 'sent') => void
  scheduledCount?: number
  sentCount?: number
}

export function Sidebar({ activeTab, setActiveTab, scheduledCount = 0, sentCount = 0 }: SidebarProps) {
  const { user } = useAuth()
  const router = useRouter()

  if (!user) return null

  return (
    <div className="w-64 border-r border-gray-100 flex flex-col bg-white h-full shrink-0">
      <div className="p-6 pb-4">
        {/* Logo */}
        <h1 className="text-3xl font-black tracking-tighter mb-6">ONB</h1>
        
        {/* User Profile Dropdown */}
        <div className="flex items-center justify-between bg-[#F8F9FA] rounded-md p-2 cursor-pointer hover:bg-gray-100 transition-colors mb-6">
          <div className="flex items-center gap-3 overflow-hidden">
            {user.avatar ? (
              <img src={user.avatar} alt={user.name} className="w-8 h-8 rounded-full" />
            ) : (
              <div className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center font-bold text-gray-500 text-sm">
                {user.name.charAt(0)}
              </div>
            )}
            <div className="flex flex-col overflow-hidden">
              <span className="text-sm font-semibold text-gray-900 truncate">{user.name}</span>
              <span className="text-xs text-gray-500 truncate">{user.email}</span>
            </div>
          </div>
          <ChevronDown className="w-4 h-4 text-gray-400 shrink-0" />
        </div>

        {/* Compose Button */}
        <button
          onClick={() => router.push('/dashboard/compose')}
          className="w-full py-2.5 rounded-full border border-primary text-primary font-medium hover:bg-primary/5 transition-colors mb-8"
        >
          Compose
        </button>

        {/* Navigation */}
        <div>
          <h2 className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2 px-2">CORE</h2>
          <nav className="space-y-1">
            <button
              onClick={() => setActiveTab('scheduled')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-md transition-colors text-sm font-medium ${
                activeTab === 'scheduled' ? 'bg-[#E8F5E9] text-gray-900' : 'text-gray-600 hover:bg-gray-50'
              }`}
            >
              <div className="flex items-center gap-3">
                <Clock className={`w-4 h-4 ${activeTab === 'scheduled' ? 'text-gray-900' : 'text-gray-500'}`} />
                Scheduled
              </div>
            </button>
            
            <button
              onClick={() => setActiveTab('sent')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-md transition-colors text-sm font-medium ${
                activeTab === 'sent' ? 'bg-[#E8F5E9] text-gray-900' : 'text-gray-600 hover:bg-gray-50'
              }`}
            >
              <div className="flex items-center gap-3">
                <SendHorizontal className={`w-4 h-4 ${activeTab === 'sent' ? 'text-gray-900' : 'text-gray-500'}`} />
                Sent
              </div>
            </button>
          </nav>
        </div>
      </div>
    </div>
  )
}
