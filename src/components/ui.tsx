import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, Camera, LoaderCircle, Upload, X } from 'lucide-react'
import type { Store } from '@/lib/store'

export function Logo() {
  return (
    <a className="logo" href="#home" aria-label="ScrapLab home">
      <img width="34" height="48" src="/mark.svg" alt="" />
      ScrapLab
    </a>
  )
}
export function Cta({
  href,
  children,
  className = '',
}: {
  href: string
  children: ReactNode
  className?: string
}) {
  return (
    <a className={'btn ' + className} href={'#' + href}>
      {children}
      <ArrowRight size={19} />
    </a>
  )
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <section className="dialogInner">
        <div className="between">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  )
}
export function Feedback({ s }: { s: Store }) {
  return (
    <>
      {s.error && (
        <p role="alert" className="error">
          {s.error}
        </p>
      )}
      {s.notice && (
        <p role="status" className="notice">
          {s.notice}
        </p>
      )}
    </>
  )
}
export function Submit({
  s,
  children,
  disabled = false,
}: {
  s: Store
  children: ReactNode
  disabled?: boolean
}) {
  return (
    <button className="btn" disabled={s.busy || disabled}>
      {s.busy ? <LoaderCircle className="animate-spin" /> : children}
    </button>
  )
}
export function Photo({
  s,
  src,
  alt,
  market = false,
}: {
  s: Store
  src: string
  alt: string
  market?: boolean
}) {
  const [url, set] = useState('')
  useEffect(() => {
    let live = true
    if (!src || src.startsWith('data:image/jpeg;') || src.startsWith('/')) return
    if (!s.db || !/^[-a-f0-9]+\/[-a-f0-9]+\.jpg$/.test(src)) return
    if (market) set(s.db.storage.from('scrap-market').getPublicUrl(src).data.publicUrl)
    else
      void s.db.storage
        .from('scrap-photos')
        .createSignedUrl(src, 3600)
        .then(({ data }) => {
          if (live) set(data?.signedUrl || '')
        })
    return () => {
      live = false
    }
  }, [src, s.db, market])
  const image = src.startsWith('data:image/jpeg;') || /^\/(studio\/)?[a-z]+\.webp$/.test(src) ? src : url
  return image ? (
    <img className="photo" src={image} alt={alt} />
  ) : (
    <span className="photo placeholder">
      <Camera />
    </span>
  )
}
async function upload(s: Store, set: (photo: string) => void, file?: File, max = 1280) {
  if (!file) return
  await s.run(async () => {
    if (file.size > 16000000 || !file.type.startsWith('image/'))
      throw Error('Choose a photo under 16 MB.')
    const bitmap = await createImageBitmap(file).catch(() => {
      throw Error('Try a JPG or PNG photo.')
    })
    const canvas = document.createElement('canvas'),
      ratio = Math.min(1, max / Math.max(bitmap.width, bitmap.height)),
      context = canvas.getContext('2d')!
    canvas.width = Math.round(bitmap.width * ratio)
    canvas.height = Math.round(bitmap.height * ratio)
    // PNG tembus pandang: tanpa alas putih, JPEG menjadikannya hitam
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    set(canvas.toDataURL('image/jpeg', 0.82))
  })
}
/** Pilih foto atau jatuhkan di sini. `small` = tombol bulat untuk layar sempit. */
export function DropPhoto({ s, set, small }: { s: Store; set: (v: string) => void; small?: boolean }) {
  const [over, setOver] = useState(false)
  return (
    <label
      className={'dropPhoto' + (small ? ' small icon' : '')}
      data-over={over || undefined}
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        void upload(s, set, e.dataTransfer.files[0], 2400)
      }}
    >
      <Upload />
      {!small && (
        <>
          <b>Upload photo</b>
          <small>or drop it here</small>
        </>
      )}
      <input
        className="sr-only"
        type="file"
        accept="image/*"
        aria-label="Upload photo"
        disabled={s.busy}
        onChange={(e) => {
          void upload(s, set, e.target.files?.[0], 2400)
          e.target.value = ''
        }}
      />
    </label>
  )
}
export function UploadPhoto({ s, src, set }: { s: Store; src: string; set: (v: string) => void }) {
  return (
    <div className="upload">
      {src && <Photo s={s} src={src} alt="Selected upload" />}
      <div className="flex flex-wrap gap-2">
        {[false, true].map((camera) => (
          <label className={'btn secondary ' + (camera ? 'camera' : '')} key={String(camera)}>
            {camera ? <Camera /> : <Upload />}
            {camera ? 'Take photo' : src ? 'Change photo' : 'Upload photo'}
            <input
              className="sr-only"
              type="file"
              accept="image/*"
              capture={camera ? 'environment' : undefined}
              disabled={s.busy}
              onChange={(e) => {
                void upload(s, set, e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </label>
        ))}
        {src && (
          <button type="button" className="icon" aria-label="Remove photo" onClick={() => set('')}>
            <X />
          </button>
        )}
      </div>
    </div>
  )
}

export function Heading({ children }: { children: ReactNode }) {
  return (
    <h1 className="sunTitle">
      {children}
      <svg
        aria-hidden
        viewBox="0 0 60 76"
        fill="none"
        stroke="var(--orange)"
        strokeWidth="4.5"
        strokeLinecap="round"
      >
        <path d="M7 19l4-14m10 19L34 8m-4 26 22-7m-20 22 16 6M23 61l8 10" />
      </svg>
    </h1>
  )
}
