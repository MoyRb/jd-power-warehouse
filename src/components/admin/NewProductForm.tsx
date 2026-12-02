'use client'

import { useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import type { Category } from '@/lib/db/types'
import { createProductAction, uploadProductImageAction } from '@/app/admin/_actions/products'

interface NewProductFormProps {
  categories: Category[]
}

interface PendingImage {
  key: string
  file: File
  previewUrl: string
}

type UploadPhase = 'editing' | 'creating' | 'uploading'

interface UploadResult {
  key: string
  name: string
  status: 'done' | 'error'
  error?: string
}

const MAX_IMAGES = 10
const MAX_SIZE = 5 * 1024 * 1024
const ALLOWED = ['image/jpeg', 'image/png', 'image/webp']

const inputClass =
  'w-full px-3 py-2.5 bg-[#1a1a1a] border border-[#2e2e2e] text-[#f6f4ee] rounded-xl text-sm placeholder-[#8c8c8c] focus:outline-none focus:border-[#f3c41b] transition-colors'
const labelClass = 'block text-sm font-medium text-[#f6f4ee] mb-1.5'

export default function NewProductForm({ categories }: NewProductFormProps) {
  const router = useRouter()
  const formRef = useRef<HTMLFormElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [pendingImages, setPendingImages] = useState<PendingImage[]>([])
  const [imageError, setImageError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [phase, setPhase] = useState<UploadPhase>('editing')
  const [uploadResults, setUploadResults] = useState<UploadResult[]>([])
  const [uploadCurrent, setUploadCurrent] = useState(0)
  const [createdId, setCreatedId] = useState<string | null>(null)
  const [, startTransition] = useTransition()

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (files.length === 0) return

    setImageError(null)
    const slots = MAX_IMAGES - pendingImages.length
    if (slots <= 0) {
      setImageError(`Maximum ${MAX_IMAGES} images per product`)
      return
    }

    const errors: string[] = []
    const valid: PendingImage[] = []

    for (const file of files.slice(0, slots)) {
      if (!ALLOWED.includes(file.type)) {
        errors.push(`"${file.name}": only JPEG, PNG, WebP allowed`)
        continue
      }
      if (file.size > MAX_SIZE) {
        errors.push(`"${file.name}": max 5 MB per file`)
        continue
      }
      valid.push({
        key: `${Date.now()}-${file.name}`,
        file,
        previewUrl: URL.createObjectURL(file),
      })
    }

    if (errors.length) setImageError(errors.join(' · '))
    if (valid.length) setPendingImages((prev) => [...prev, ...valid])
  }

  function removeImage(key: string) {
    setPendingImages((prev) => {
      const item = prev.find((p) => p.key === key)
      if (item) URL.revokeObjectURL(item.previewUrl)
      return prev.filter((p) => p.key !== key)
    })
  }

  function makePrimary(key: string) {
    setPendingImages((prev) => {
      const idx = prev.findIndex((p) => p.key === key)
      if (idx <= 0) return prev
      const next = [...prev]
      const [item] = next.splice(idx, 1)
      next.unshift(item)
      return next
    })
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!formRef.current) return
    setFormError(null)

    const formData = new FormData(formRef.current)

    setPhase('creating')
    const result = await createProductAction(formData)
    if (result.error || !result.id) {
      setFormError(result.error ?? 'Failed to create product')
      setPhase('editing')
      return
    }

    const productId = result.id
    setCreatedId(productId)

    if (pendingImages.length === 0) {
      router.push('/admin/products')
      return
    }

    setPhase('uploading')
    setUploadCurrent(0)
    const results: UploadResult[] = []

    for (let i = 0; i < pendingImages.length; i++) {
      setUploadCurrent(i + 1)
      const item = pendingImages[i]
      const fd = new FormData()
      fd.set('file', item.file)
      const res = await uploadProductImageAction(productId, fd)
      results.push({
        key: item.key,
        name: item.file.name,
        status: res.error ? 'error' : 'done',
        error: res.error,
      })
      setUploadResults([...results])
    }

    const failed = results.filter((r) => r.status === 'error')
    if (failed.length === 0) {
      router.push('/admin/products')
    } else {
      // Stay on results screen — user can retry via edit page
    }
  }

  async function retryFailed() {
    if (!createdId) return
    const failedKeys = new Set(uploadResults.filter((r) => r.status === 'error').map((r) => r.key))
    const toRetry = pendingImages.filter((p) => failedKeys.has(p.key))
    if (toRetry.length === 0) return

    setUploadResults((prev) => prev.map((r) => failedKeys.has(r.key) ? { ...r, status: 'done', error: undefined } : r))

    const updatedResults = [...uploadResults]
    for (const item of toRetry) {
      const idx = updatedResults.findIndex((r) => r.key === item.key)
      if (idx !== -1) updatedResults[idx] = { ...updatedResults[idx], status: 'done', error: undefined }

      const fd = new FormData()
      fd.set('file', item.file)
      const res = await uploadProductImageAction(createdId, fd)
      if (res.error) {
        if (idx !== -1) updatedResults[idx] = { ...updatedResults[idx], status: 'error', error: res.error }
      }
      setUploadResults([...updatedResults])
    }

    const stillFailed = updatedResults.filter((r) => r.status === 'error')
    if (stillFailed.length === 0) {
      router.push('/admin/products')
    }
  }

  // ── Upload progress / results screen ──────────────────────────────────────
  if (phase === 'creating') {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-4">
        <div className="w-8 h-8 border-2 border-[#f3c41b] border-t-transparent rounded-full animate-spin" />
        <p className="text-[#8c8c8c] text-sm">Creating product…</p>
      </div>
    )
  }

  if (phase === 'uploading') {
    const errors = uploadResults.filter((r) => r.status === 'error')
    const finished = uploadResults.length === pendingImages.length

    return (
      <div className="max-w-lg space-y-6">
        <div>
          <h2 className="text-[#f6f4ee] font-bold text-sm mb-1">
            {finished
              ? errors.length > 0
                ? `Upload complete — ${errors.length} file(s) failed`
                : 'All images uploaded!'
              : `Uploading images… (${uploadCurrent}/${pendingImages.length})`}
          </h2>
          {!finished && (
            <div className="w-full h-1.5 bg-[#2e2e2e] rounded-full overflow-hidden mt-2">
              <div
                className="h-full bg-[#f3c41b] transition-all duration-300"
                style={{ width: `${(uploadCurrent / pendingImages.length) * 100}%` }}
              />
            </div>
          )}
        </div>

        <ul className="space-y-2">
          {pendingImages.map((item) => {
            const res = uploadResults.find((r) => r.key === item.key)
            const status = res?.status ?? 'uploading'
            return (
              <li key={item.key} className="flex items-center gap-3 text-sm">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.previewUrl} alt="" className="w-10 h-10 rounded-lg object-cover border border-[#2e2e2e] shrink-0" />
                <span className="text-[#f6f4ee] flex-1 truncate">{item.file.name}</span>
                {status === 'uploading' && (
                  <span className="text-[#8c8c8c] text-xs shrink-0">Uploading…</span>
                )}
                {status === 'done' && (
                  <span className="text-green-400 text-xs shrink-0">✓ Done</span>
                )}
                {status === 'error' && (
                  <span className="text-red-400 text-xs shrink-0 max-w-[180px] text-right">{res?.error ?? 'Failed'}</span>
                )}
              </li>
            )
          })}
        </ul>

        {finished && errors.length > 0 && (
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => startTransition(() => { void retryFailed() })}
              className="px-5 py-2.5 bg-[#f3c41b] text-[#0f0f0f] font-black text-sm rounded-xl hover:bg-[#e8b818] transition-colors"
            >
              Retry Failed ({errors.length})
            </button>
            <a
              href={`/admin/products/${createdId}/edit`}
              className="px-5 py-2.5 bg-[#2e2e2e] text-[#f6f4ee] font-medium text-sm rounded-xl hover:bg-[#3e3e3e] transition-colors"
            >
              Go to Edit Page
            </a>
          </div>
        )}
      </div>
    )
  }

  // ── Editing phase ──────────────────────────────────────────────────────────
  return (
    <form ref={formRef} onSubmit={handleSubmit} className="space-y-5 max-w-2xl">
      {formError && (
        <div className="px-4 py-3 bg-red-900/20 border border-red-700/40 rounded-xl">
          <p className="text-red-400 text-sm">{formError}</p>
        </div>
      )}

      <div className="grid sm:grid-cols-2 gap-5">
        <div className="sm:col-span-2">
          <label className={labelClass}>Name <span className="text-red-400">*</span></label>
          <input
            type="text"
            name="name"
            required
            placeholder="Product name"
            className={inputClass}
          />
        </div>

        <div className="sm:col-span-2">
          <label className={labelClass}>Description</label>
          <textarea
            name="description"
            rows={4}
            placeholder="Product description"
            className={`${inputClass} resize-y`}
          />
        </div>

        <div>
          <label className={labelClass}>Price <span className="text-red-400">*</span></label>
          <input
            type="number"
            name="price"
            required
            min="0"
            step="0.01"
            placeholder="0.00"
            className={inputClass}
          />
        </div>

        <div>
          <label className={labelClass}>Original Price</label>
          <input
            type="number"
            name="original_price"
            min="0"
            step="0.01"
            placeholder="0.00"
            className={inputClass}
          />
        </div>

        <div>
          <label className={labelClass}>SKU</label>
          <input
            type="text"
            name="sku"
            placeholder="SKU-001"
            className={inputClass}
          />
        </div>

        <div>
          <label className={labelClass}>Category</label>
          <select name="category_id" defaultValue="" className={inputClass}>
            <option value="">— No category —</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>

        <div>
          <label className={labelClass}>Status</label>
          <select name="status" defaultValue="draft" className={inputClass}>
            <option value="draft">Draft</option>
            <option value="published">Published</option>
            <option value="archived">Archived</option>
          </select>
        </div>

        <div>
          <label className={labelClass}>Badge</label>
          <select name="badge" defaultValue="" className={inputClass}>
            <option value="">— None —</option>
            <option value="Sale">Sale</option>
            <option value="New">New</option>
          </select>
        </div>
      </div>

      {/* ── Image pre-upload queue ──────────────────────────────────────────── */}
      <div className="border-t border-[#2e2e2e] pt-5">
        <div className="flex items-center justify-between mb-3">
          <label className="block text-sm font-medium text-[#f6f4ee]">
            Images{' '}
            <span className="text-[#8c8c8c] font-normal">({pendingImages.length}/{MAX_IMAGES}) — optional</span>
          </label>
          <button
            type="button"
            disabled={pendingImages.length >= MAX_IMAGES}
            onClick={() => fileInputRef.current?.click()}
            className="px-3 py-1.5 text-xs bg-[#2e2e2e] text-[#f6f4ee] rounded-lg hover:bg-[#3e3e3e] transition-colors disabled:opacity-50"
          >
            {pendingImages.length >= MAX_IMAGES ? 'Limit reached' : '+ Add Images'}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={handleFileChange}
            className="hidden"
          />
        </div>

        {imageError && (
          <div className="mb-3 px-3 py-2 bg-red-900/20 border border-red-700/40 rounded-lg flex items-center justify-between">
            <p className="text-red-400 text-xs">{imageError}</p>
            <button type="button" onClick={() => setImageError(null)} className="text-red-400 text-sm ml-2">×</button>
          </div>
        )}

        {pendingImages.length === 0 ? (
          <div
            className="border border-dashed border-[#2e2e2e] rounded-xl p-8 flex flex-col items-center gap-3 cursor-pointer hover:border-[#f3c41b]/40 transition-colors"
            onClick={() => fileInputRef.current?.click()}
          >
            <p className="text-[#8c8c8c] text-sm text-center">
              Click to select images, or skip — you can add them after creating the product.
            </p>
            <p className="text-[#555] text-xs">JPEG · PNG · WebP · Max 5 MB each · Up to {MAX_IMAGES} images</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {pendingImages.map((item, idx) => (
              <div
                key={item.key}
                className="relative group bg-[#1a1a1a] border border-[#2e2e2e] rounded-xl overflow-hidden"
              >
                <div className="aspect-square">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={item.previewUrl} alt="Preview" className="w-full h-full object-cover" />
                </div>

                {idx === 0 && (
                  <div className="absolute top-1 left-1 px-1.5 py-0.5 bg-[#f3c41b] text-black text-[10px] font-bold rounded">
                    Primary
                  </div>
                )}

                <div className="absolute top-1 right-1 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  {idx !== 0 && (
                    <button
                      type="button"
                      onClick={() => makePrimary(item.key)}
                      className="w-5 h-5 bg-[#f3c41b]/90 text-black rounded-full text-[9px] flex items-center justify-center font-bold"
                      title="Make primary"
                    >
                      ★
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => removeImage(item.key)}
                    className="w-5 h-5 bg-black/70 text-white rounded-full text-xs flex items-center justify-center hover:bg-red-900/80"
                    aria-label="Remove image"
                  >
                    ×
                  </button>
                </div>

                <div className="px-1.5 py-1 border-t border-[#2e2e2e] bg-[#141414]">
                  <p className="text-[10px] text-[#8c8c8c] truncate" title={item.file.name}>
                    {item.file.name}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center gap-3 pt-2">
        <button
          type="submit"
          className="px-6 py-2.5 bg-[#f3c41b] text-[#0f0f0f] font-black text-sm rounded-xl hover:bg-[#e8b818] transition-colors"
        >
          {pendingImages.length > 0
            ? `Create Product & Upload ${pendingImages.length} Image${pendingImages.length > 1 ? 's' : ''}`
            : 'Create Product'}
        </button>
        <a
          href="/admin/products"
          className="px-4 py-2.5 text-[#8c8c8c] text-sm hover:text-[#f6f4ee] transition-colors"
        >
          Cancel
        </a>
      </div>
    </form>
  )
}
