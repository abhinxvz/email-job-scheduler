'use client'

import { useQuery } from '@tanstack/react-query'
import { emailAPI } from '@/lib/api'
import { Star, Inbox } from 'lucide-react'

export function SentJobs() {
  const { data: history, isLoading } = useQuery({
    queryKey: ['email-history'],
    queryFn: emailAPI.getSent,
    refetchInterval: 10000,
  })

  if (isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center h-[50vh]">
        <div className="w-8 h-8 border-4 border-primary/20 border-t-primary rounded-full animate-spin" />
      </div>
    )
  }

  if (!history || history.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center h-[50vh] text-gray-400">
        <Inbox className="w-12 h-12 mb-4 text-gray-200" />
        <p className="text-lg font-medium text-gray-500">No sent emails</p>
        <p className="text-sm">Emails that have been successfully delivered will appear here.</p>
      </div>
    )
  }

  return (
    <div className="w-full">
      {history.map((job: any) => {
        return (
          <div key={job.id} className="flex items-center px-6 py-4 border-b border-gray-50 hover:bg-gray-50 transition-colors group cursor-pointer">
            
            {/* Recipient */}
            <div className="w-48 shrink-0 flex items-center gap-2">
              <span className="text-sm font-semibold text-gray-900 truncate">
                To: {job.recipientEmail.split('@')[0]}
              </span>
            </div>
            
            {/* Badge */}
            <div className="w-40 shrink-0">
               <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-gray-200 bg-gray-100 text-gray-600 text-[10px] font-bold">
                 Sent
               </div>
            </div>

            {/* Subject and Snippet */}
            <div className="flex-1 min-w-0 flex items-center gap-2">
               <span className="text-sm font-bold text-gray-900 truncate">{job.subject}</span>
               <span className="text-sm text-gray-400 truncate">- Delivered successfully via Ethereal</span>
            </div>

            {/* Actions */}
            <div className="w-12 shrink-0 flex justify-end opacity-0 group-hover:opacity-100 transition-opacity">
               <button className="text-gray-300 hover:text-gray-500 transition-colors">
                 <Star className="w-4 h-4" />
               </button>
            </div>
            
          </div>
        )
      })}
    </div>
  )
}
