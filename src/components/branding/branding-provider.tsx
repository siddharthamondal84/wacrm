'use client'

import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { MessageSquare } from 'lucide-react'
import Image from 'next/image'

type Brand = { name: string; logoUrl: string | null; canEdit: boolean }
const fallback: Brand = { name: 'CRM Template for WhatsApp', logoUrl: null, canEdit: false }
const BrandingContext = createContext<{ brand: Brand; update: (brand: Brand) => void }>({ brand: fallback, update: () => {} })

export function BrandingProvider({ children }: { children: React.ReactNode }) {
  const [brand, setBrand] = useState<Brand>(fallback)
  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/branding', { signal: controller.signal, cache: 'no-store' })
      .then((response) => response.ok ? response.json() : null)
      .then((value) => { if (value && !controller.signal.aborted) setBrand(value) })
      .catch(() => {})
    return () => controller.abort()
  }, [])
  const update = useCallback((value: Brand) => setBrand(value), [])
  return <BrandingContext.Provider value={{ brand, update }}>{children}</BrandingContext.Provider>
}

export function useBranding() { return useContext(BrandingContext) }

export function BrandMark({ className = 'h-8 w-8', iconClassName = 'h-4 w-4' }: { className?: string; iconClassName?: string }) {
  const { brand } = useBranding()
  return <span className={`flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-primary text-primary-foreground ${className}`}>
    {brand.logoUrl ? <Image src={brand.logoUrl} alt="" width={48} height={48} unoptimized className="h-full w-full object-contain" /> : <MessageSquare className={iconClassName} />}
  </span>
}
