'use client'

import { useAuth } from '@/hooks/useAuth'
import { motion } from 'framer-motion'
import { LogOut, Bell, Settings } from 'lucide-react'

interface User {
  id: string
  email: string
  name: string
  avatar?: string
}

interface HeaderProps {
  user: User
}

export function Header({ user }: HeaderProps) {
  const { logout } = useAuth()

  return (
    <motion.header 
      initial={{ y: -20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className="glass-panel mx-6 mt-4 mb-8 px-6 py-4 flex items-center justify-between sticky top-4 z-50"
    >
      <div className="flex items-center space-x-3">
        <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center border border-primary/30">
          <span className="font-bold text-primary text-xl">E</span>
        </div>
        <div>
          <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-white to-gray-400">
            Email Job Scheduler
          </h1>
          <p className="text-xs text-muted-foreground font-medium">Enterprise Email Infrastructure</p>
        </div>
      </div>
      
      <div className="flex items-center space-x-6">
        <div className="flex items-center space-x-4">
          <button 
            onClick={() => window.location.href = `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/v1/slack/authorize?accountId=${user.id}`}
            className="flex items-center gap-2 bg-[#4A154B] text-white px-3 py-1.5 rounded-lg text-sm font-medium hover:bg-[#4A154B]/90 transition-colors border border-white/10"
            title="Connect Slack for rate limit notifications"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current">
              <path d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zm1.271 0a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313zM8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zm0 1.271a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312zm10.122 2.52a2.528 2.528 0 0 1 2.522-2.52 2.528 2.528 0 0 1 2.521 2.52 2.528 2.528 0 0 1-2.521 2.522h-2.522V8.833zm-1.268 0a2.528 2.528 0 0 1-2.523 2.522 2.528 2.528 0 0 1-2.52-2.522V2.52A2.528 2.528 0 0 1 17.688 0a2.528 2.528 0 0 1 2.523 2.522v6.312zM15.166 18.96a2.528 2.528 0 0 1 2.522 2.521 2.528 2.528 0 0 1-2.522 2.521 2.528 2.528 0 0 1-2.523-2.521v-2.521h2.523zm0-1.268a2.528 2.528 0 0 1-2.522-2.523 2.528 2.528 0 0 1 2.522-2.52h6.312a2.528 2.528 0 0 1 2.522 2.52 2.528 2.528 0 0 1-2.522 2.523h-6.312z"/>
            </svg>
            Connect Slack
          </button>
          
          <button className="text-muted-foreground hover:text-white transition-colors">
            <Bell className="w-5 h-5" />
          </button>
          <button className="text-muted-foreground hover:text-white transition-colors">
            <Settings className="w-5 h-5" />
          </button>
        </div>
        
        <div className="h-8 w-[1px] bg-white/10" />

        <div className="flex items-center space-x-4 group cursor-pointer">
          <div className="text-right hidden sm:block">
            <p className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">{user.name}</p>
            <p className="text-xs text-muted-foreground">{user.email}</p>
          </div>
          {user.avatar ? (
            <img
              src={user.avatar}
              alt={user.name}
              className="h-10 w-10 rounded-full border border-white/20 p-0.5 object-cover"
            />
          ) : (
             <div className="h-10 w-10 rounded-full border border-white/20 bg-secondary flex items-center justify-center font-bold">
               {user.name.charAt(0)}
             </div>
          )}
        </div>
        
        <button
          onClick={logout}
          className="flex items-center justify-center p-2 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20 hover:text-red-300 transition-all border border-red-500/20 group"
          title="Logout"
        >
          <LogOut className="w-5 h-5 group-hover:scale-110 transition-transform" />
        </button>
      </div>
    </motion.header>
  )
}
