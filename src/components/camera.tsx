import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Camera, CameraOff, RefreshCw, Scan } from 'lucide-react'

/** Kamera langsung di halaman, di sebelah petunjuknya (`children`), tombol unggah, dan pilihan lain. */
export function CameraScan({
  onPhoto,
  disabled,
  children,
  upload,
  more,
}: {
  onPhoto: (photo: string) => void
  disabled?: boolean
  children?: ReactNode
  upload?: ReactNode
  more?: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [facing, setFacing] = useState<'environment' | 'user'>('environment')
  const [several, setSeveral] = useState(false)
  const video = useRef<HTMLVideoElement>(null)

  function start() {
    setReady(false)
    setError('')
    setOpen(true)
  }
  useEffect(() => {
    // izin sudah pernah diberikan: langsung menyala, tanpa bertanya lagi
    let live = true
    navigator.permissions
      ?.query({ name: 'camera' as PermissionName })
      .then((p) => {
        if (live && p.state === 'granted') setOpen(true)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [])
  useEffect(() => {
    if (!open) return
    let cancelled = false
    let stream: MediaStream | undefined
    const stop = () => stream?.getTracks().forEach((track) => track.stop())
    const fail = (message: string) => {
      stop()
      if (cancelled) return
      setError(message)
      setOpen(false)
    }
    const hide = () => {
      if (document.hidden) setOpen(false)
    }
    document.addEventListener('visibilitychange', hide)
    async function run() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing }, width: { ideal: 1920 } },
          audio: false,
        })
        if (cancelled || !video.current) return stop()
        stream.getVideoTracks()[0].onended = () => fail('The camera was disconnected.')
        video.current.srcObject = stream
        await video.current.play()
        const devices = await navigator.mediaDevices.enumerateDevices?.()
        if (!cancelled) setSeveral((devices ?? []).filter((d) => d.kind === 'videoinput').length > 1)
      } catch {
        fail('The camera did not open. Allow camera access in your browser, or upload a photo.')
      }
    }
    void run()
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', hide)
      stop()
    }
  }, [open, facing])

  function capture() {
    const source = video.current
    if (!source?.videoWidth || source.readyState < 2) return
    // ambil persis bagian yang terlihat di layar
    const { videoWidth: vw, videoHeight: vh, clientWidth: cw, clientHeight: ch } = source
    const zoom = Math.max(cw / vw, ch / vh) || 1
    const w = Math.min(vw, cw / zoom || vw),
      h = Math.min(vh, ch / zoom || vh)
    const scale = Math.min(1, 2400 / Math.max(w, h))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(w * scale)
    canvas.height = Math.round(h * scale)
    const context = canvas.getContext('2d')
    if (!context) {
      setError('This frame could not be captured. Upload a photo instead.')
      return setOpen(false)
    }
    context.drawImage(source, (vw - w) / 2, (vh - h) / 2, w, h, 0, 0, canvas.width, canvas.height)
    setOpen(false)
    onPhoto(canvas.toDataURL('image/jpeg', 0.92))
  }

  return (
    <div className="scanShoot scanStart">
      <div className="scanFrame cameraBox">
        {open ? (
          <>
            <video
              ref={video}
              muted
              playsInline
              autoPlay
              aria-label="Camera view"
              onPlaying={() => setReady(true)}
            />
            {!ready && <p role="status">Starting the camera…</p>}
            <button
              type="button"
              className="shutter"
              aria-label="Take photo"
              disabled={!ready || disabled}
              onClick={capture}
            />
            {several && (
              <button
                type="button"
                className="icon"
                aria-label="Switch camera"
                onClick={() => {
                  setReady(false)
                  setFacing(facing === 'user' ? 'environment' : 'user')
                }}
              >
                <RefreshCw />
              </button>
            )}
          </>
        ) : (
          <div className="scanArt" aria-hidden="true">
            <img src="/cardboard.webp" alt="" />
            <img src="/bottle.webp" alt="" />
            <img src="/tin.webp" alt="" />
            <Scan strokeWidth={0.45} />
          </div>
        )}
      </div>
      <aside>
        {children}
        {error && <p role="alert">{error}</p>}
        <div className="shootActions">
          {open ? (
            <button type="button" className="btn secondary" onClick={() => setOpen(false)}>
              <CameraOff /> Close camera
            </button>
          ) : (
            <button type="button" className="btn hot" disabled={disabled} onClick={start}>
              <Camera /> {error ? 'Try again' : 'Open camera'}
            </button>
          )}
          {upload}
        </div>
        {more}
      </aside>
    </div>
  )
}
