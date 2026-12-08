import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'

export function VerificationDocumentPreview({type,url}: {type:string;url:string}) {
  if (type === 'application/pdf') return <PdfPreview url={url} />
  if (type === 'image/heic') return <HeicPreview url={url} />
  return <img alt="Student verification document" src={url} referrerPolicy="no-referrer" className="mx-auto max-h-[65vh] max-w-full object-contain" />
}

function HeicPreview({url}: {url:string}) {
  const [source,setSource] = useState('')
  const [failed,setFailed] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    let objectUrl: string | undefined
    void (async () => {
      const [response,{heicTo}] = await Promise.all([
        fetch(url,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'}),
        import('heic-to/csp'),
      ])
      if (!response.ok) throw Error('Unable to load document')
      const jpeg = await heicTo({blob:await response.blob(),type:'image/jpeg'})
      if (!controller.signal.aborted) {
        objectUrl = URL.createObjectURL(jpeg)
        setSource(objectUrl)
      }
    })().catch(() => {if (!controller.signal.aborted) setFailed(true)})
    return () => {controller.abort();if (objectUrl) URL.revokeObjectURL(objectUrl)}
  },[url])
  if (failed) return <p role="alert">The HEIC preview could not be loaded. Reopen the application and try again.</p>
  if (!source) return <p role="status">Opening image…</p>
  return <img alt="Student verification document" src={source} className="mx-auto max-h-[65vh] max-w-full object-contain" />
}

function PdfPreview({url}: {url:string}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [page,setPage] = useState(1)
  const [pages,setPages] = useState(0)
  const [status,setStatus] = useState<'loading'|'ready'|'error'>('loading')
  useEffect(() => {
    const controller = new AbortController()
    let cleanup: (() => void) | undefined
    setStatus('loading')
    void (async () => {
      const [pdf,{default:workerSrc},response] = await Promise.all([
        import('pdfjs-dist'),
        import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
        fetch(url,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'}),
      ])
      if (!response.ok) throw Error('Unable to load document')
      const data = await response.arrayBuffer()
      const canvas = ref.current
      if (!canvas || controller.signal.aborted) return
      pdf.GlobalWorkerOptions.workerSrc = workerSrc
      const loading = pdf.getDocument({data,enableXfa:false,useWasm:false,maxImageSize:20_000_000})
      cleanup = () => { void loading.destroy().catch(() => {}) }
      const doc = await loading.promise
      const current = await doc.getPage(page)
      if (controller.signal.aborted) return
      setPages(doc.numPages)
      const size = current.getViewport({scale:1})
      const viewport = current.getViewport({scale:Math.min(2,1600/Math.max(size.width,size.height))})
      canvas.width = Math.ceil(viewport.width)
      canvas.height = Math.ceil(viewport.height)
      await current.render({canvas,viewport,annotationMode:pdf.AnnotationMode.DISABLE}).promise
      if (!controller.signal.aborted) setStatus('ready')
    })().catch(() => {if (!controller.signal.aborted) setStatus('error')})
    return () => {controller.abort();cleanup?.()}
  },[url,page])
  return <div className="space-y-2">
    {status === 'loading' && <p role="status">Opening PDF…</p>}
    {status === 'error' && <p role="alert">The PDF preview could not be loaded. Reopen the application and try again.</p>}
    <div className="max-h-[60vh] overflow-auto">
      <canvas hidden={status !== 'ready'} aria-label={`PDF page ${page}`} ref={ref} className="mx-auto max-w-full" />
    </div>
    {pages > 1 && <div className="flex items-center gap-2">
      <Button variant="outline" disabled={page === 1 || status === 'loading'} onClick={() => setPage(page-1)}>Previous page</Button>
      <span className="text-sm">{page} of {pages}</span>
      <Button variant="outline" disabled={page === pages || status === 'loading'} onClick={() => setPage(page+1)}>Next page</Button>
    </div>}
  </div>
}
