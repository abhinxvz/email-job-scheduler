'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/hooks/useAuth'
import { Sidebar } from '@/components/Sidebar'
import { ScheduledJobs } from '@/components/ScheduledJobs'
import { SentJobs } from '@/components/SentJobs'
import { Search, Filter, RefreshCw } from 'lucide-react'

type Tab = 'scheduled' | 'sent'

export default function DashboardPage() {
  const { user, loading } = useAuth()
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<Tab>('scheduled')

  useEffect(() => {
    if (!loading && !user) {
      router.push('/login')
    }
  }, [user, loading, router])

  if (loading || !user) {
    return <div className="min-h-screen bg-[#1C1C1E] flex items-center justify-center text-white">Loading...</div>
  }

  return (
    <div className="min-h-screen bg-[#1C1C1E] p-4 flex">
      <div className="bg-white w-full rounded-xl flex shadow-2xl overflow-hidden h-[calc(100vh-2rem)]">
        
        <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} scheduledCount={12} sentCount={785} />
        
        <main className="flex-1 flex flex-col bg-white">
          {/* Top Bar */}
          <div className="flex items-center gap-4 p-6 border-b border-gray-50 h-20 shrink-0">
             <div className="relative flex-1 max-w-xl">
               <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
               <input 
                 type="text" 
                 placeholder="Search" 
                 className="w-full bg-[#F8F9FA] pl-10 pr-4 py-2 rounded-md text-sm outline-none focus:ring-1 focus:ring-primary/30 transition-shadow"
               />
             </div>
             <button className="p-2 text-gray-400 hover:text-gray-600 transition-colors">
               <Filter className="w-4 h-4" />
             </button>
             <button className="p-2 text-gray-400 hover:text-gray-600 transition-colors">
               <RefreshCw className="w-4 h-4" />
             </button>
          </div>

          {/* List Content */}
          <div className="flex-1 overflow-auto">
            {activeTab === 'scheduled' ? <ScheduledJobs /> : <SentJobs />}
          </div>
        </main>

      </div>
    </div>
  )
}
