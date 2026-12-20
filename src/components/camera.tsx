import { useEffect, useRef, useState } from 'react'
import { Camera } from 'lucide-react'
import { Modal } from './ui'

export function CameraScan({ onPhoto }: { onPhoto: (photo: string) => void }) {
  const [open, setOpen] = useState(false)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const video = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    let stream: MediaStream | undefined
    const stop = () => stream?.getTracks().forEach((track) => track.stop())
    const hide = () => {
      if (document.hidden) setOpen(false)
    }
    document.addEventListener('visibilitychange', hide)
    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
          audio: false,
        })
        if (cancelled || !video.current) return stop()
        stream.getVideoTracks()[0].onended = () => {
          if (!cancelled) setError('Camera disconnected. Close this window and try again.')
        }
        video.current.srcObject = stream
        await video.current.play()
      } catch {
        stop()
        if (!cancelled)
          setError(
            'Cannot open the camera. Check camera permissions or close this window and upload a photo.',
          )
      }
    }
    void start()
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', hide)
      stop()
    }
  }, [open])

  function capture() {
    const source = video.current
    if (!source?.videoWidth || source.readyState < 2) return
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, 1280 / Math.max(source.videoWidth, source.videoHeight))
    canvas.width = source.videoWidth * scale
    canvas.height = source.videoHeight * scale
    const context = canvas.getContext('2d')
    if (!context) return setError('Cannot capture this frame. Please upload a photo.')
    context.drawImage(source, 0, 0, canvas.width, canvas.height)
    setOpen(false)
    onPhoto(canvas.toDataURL('image/jpeg', 0.82))
  }

  return (
    <>
      <button
        type="button"
        className="btn"
        onClick={() => {
          setReady(false)
          setError('')
          setOpen(true)
        }}
      >
        <Camera /> Open camera
      </button>
      {open && (
        <Modal title="Scan materials" close={() => setOpen(false)}>
          {error ? (
            <p role="alert">{error}</p>
          ) : (
            <div className="stack">
              <video
                className="w-full max-h-[55dvh] rounded-xl bg-black"
                ref={video}
                muted
                playsInline
                autoPlay
                onPlaying={() => setReady(true)}
              />
              <p role="status">
                {ready ? 'Keep all items in the frame.' : 'Allow camera access to start scanning.'}
              </p>
              <button type="button" className="btn hot" disabled={!ready} onClick={capture}>
                <Camera /> Capture and scan
              </button>
            </div>
          )}
        </Modal>
      )}
    </>
  )
}
