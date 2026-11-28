'use client'

import { useEffect, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/hooks/useAuth'
import { authAPI } from '@/lib/api'
import toast from 'react-hot-toast'

declare global {
  interface Window {
    google: any
  }
}

export default function LoginPage() {
  const router = useRouter()
  const { user, login } = useAuth()
  const [isGoogleLoaded, setIsGoogleLoaded] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const handleCredentialResponse = useCallback(
    async (response: any) => {
      try {
        const base64Url = response.credential.split('.')[1]
        const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/')
        const jsonPayload = decodeURIComponent(
          atob(base64)
            .split('')
            .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
            .join('')
        )
        const userInfo = JSON.parse(jsonPayload)

        const result = await authAPI.verify(response.credential, userInfo)
        login(result.token, result.user)
        toast.success('Authentication successful')
        router.push('/dashboard')
      } catch (error: any) {
        console.error('Login error:', error)
        toast.error(error.response?.data?.error || 'Authentication failed')
      }
    },
    [login, router]
  )

  useEffect(() => {
    if (user) {
      router.push('/dashboard')
      return
    }

    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.defer = true
    document.body.appendChild(script)

    script.onload = () => {
      setIsGoogleLoaded(true)
      const btnEl = document.getElementById('google-signin-button')
      if (window.google && btnEl) {
        window.google.accounts.id.initialize({
          client_id: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || 'dummy-client-id-for-ui',
          callback: handleCredentialResponse,
        })

        window.google.accounts.id.renderButton(btnEl, {
          theme: 'outline',
          size: 'large',
          width: 300,
          shape: 'rectangular',
          logo_alignment: 'center',
        })
      }
    }

    return () => {
      if (script.parentNode) {
        script.parentNode.removeChild(script)
      }
    }
  }, [user, router, handleCredentialResponse])

  const handleEmailLogin = (e: React.FormEvent) => {
    e.preventDefault()
    toast.error('Please use Google Login to continue.')
  }

  return (
    <div className="flex items-center justify-center min-h-screen p-3 sm:p-4 bg-[#1C1C1E]">
      <div className="bg-white w-full max-w-6xl min-h-[calc(100dvh-2rem)] sm:h-[calc(100vh-4rem)] rounded-xl flex items-center justify-center shadow-2xl relative overflow-hidden p-4">
        <div className="w-full max-w-md p-6 sm:p-10 bg-white border border-gray-100 rounded-xl shadow-[0_4px_24px_rgba(0,0,0,0.04)]">
          <h1 className="text-2xl sm:text-3xl font-bold text-center text-gray-900 mb-6 sm:mb-8">Login</h1>

          <div className="flex justify-center mb-6 sm:mb-8 h-10 w-full relative">
            <div
              id="google-signin-button"
              className={`absolute inset-0 flex justify-center z-10 ${
                !isGoogleLoaded ? 'opacity-0' : 'opacity-100 transition-opacity'
              }`}
            />

            <div
              className={`absolute inset-0 w-full bg-[#E8F5E9] text-gray-800 rounded-md flex items-center justify-center gap-2 text-sm font-medium border border-[#C8E6C9] pointer-events-none ${
                isGoogleLoaded ? 'opacity-0' : 'opacity-100'
              }`}
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              Login with Google
            </div>
          </div>

          <div className="relative flex items-center py-4 sm:py-5 mb-4">
            <div className="flex-grow border-t border-gray-100" />
            <span className="flex-shrink-0 mx-4 text-gray-400 text-xs">or sign up through email</span>
            <div className="flex-grow border-t border-gray-100" />
          </div>

          <form onSubmit={handleEmailLogin} className="space-y-4">
            <div>
              <input
                type="email"
                placeholder="Email ID"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-[#F3F4F6] text-gray-900 px-4 py-3 rounded-md outline-none focus:ring-1 focus:ring-primary/50 text-base sm:text-sm placeholder:text-gray-400"
              />
            </div>
            <div>
              <input
                type="password"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-[#F3F4F6] text-gray-900 px-4 py-3 rounded-md outline-none focus:ring-1 focus:ring-primary/50 text-base sm:text-sm placeholder:text-gray-400"
              />
            </div>
            <button
              type="submit"
              className="w-full bg-primary hover:bg-primary/90 text-white font-medium py-3 rounded-md transition-colors mt-2"
            >
              Login
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
