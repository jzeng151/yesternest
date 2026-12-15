import { useState, useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
export function Sheet({
  title,
  close,
  children,
  locked = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  locked?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        if (!locked) close()
      }}
    >
      <div className="sheet">
        <div className="sheet-head">
          <h2>{title}</h2>
          <button disabled={locked} className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function useMedia(asset?: Blob | string) {
  const [link, set] = useState('')
  useEffect(() => {
    if (!asset || typeof asset === 'string') return
    const url = URL.createObjectURL(asset)
    set(url)
    return () => URL.revokeObjectURL(url)
  }, [asset])
  return typeof asset === 'string' ? asset : asset ? link : undefined
}
export const message = (e: unknown) => (e instanceof Error ? e.message : 'Please try again.')
