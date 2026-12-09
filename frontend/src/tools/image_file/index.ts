import exifr from 'exifr'
import type { Field, ToolSpec } from '../../types'
import { fmtBytes } from '../../utils/format'
import { fileF, serverSpec } from '../_shared'

const IMG = '.jpg,.jpeg,.png,.webp,.bmp,.gif'
const imgs = fileF(true, 'Ảnh (JPG, PNG, WebP, BMP, GIF)', IMG)
const q = (def = 80): Field => ({ name: 'quality', label: 'Chất lượng (1–95)', type: 'number', min: 1, max: 95, half: true, hint: `Mặc định ${def}.` })
const S = 'Ảnh gửi tới backend, tự xóa sau khi xử lý. Một ảnh → trả file ảnh; nhiều ảnh → trả file ZIP.'
const pics = [{ label: 'Ảnh mẫu PNG', href: 'sample_photo.png' }, { label: 'Ảnh mẫu JPG', href: 'sample_photo.jpg' }]

export const imageFileSpecs: Record<string, ToolSpec> = {
  'image-compressor': serverSpec('/api/files/image-compress', [imgs, q(75)], {
    defaults: { quality: 75 }, sampleFiles: pics, help: ['Chọn một hoặc nhiều ảnh.', 'Kéo chất lượng thấp hơn để nhỏ hơn (JPG/WebP). Nếu bản nén lớn hơn ảnh gốc, tool giữ nguyên ảnh gốc.', S],
  }),
  'image-resizer': serverSpec('/api/files/image-resize', [imgs,
    { name: 'mode', label: 'Chế độ', type: 'select', options: [{ value: 'fit', label: 'Vừa khung (giữ tỷ lệ)' }, { value: 'exact', label: 'Kích thước chính xác' }, { value: 'percent', label: 'Theo phần trăm' }] },
    { name: 'width', label: 'Rộng (px)', type: 'number', half: true, min: 0, showIf: (v) => v.mode !== 'percent' }, { name: 'height', label: 'Cao (px)', type: 'number', half: true, min: 0, showIf: (v) => v.mode !== 'percent' },
    { name: 'percent', label: 'Phần trăm (%)', type: 'number', half: true, min: 1, showIf: (v) => v.mode === 'percent' },
    { name: 'fmt', label: 'Định dạng xuất', type: 'select', half: true, options: [{ value: 'keep', label: 'Giữ nguyên' }, { value: 'jpg', label: 'JPG' }, { value: 'png', label: 'PNG' }, { value: 'webp', label: 'WebP' }] }, q(85)], {
    defaults: { mode: 'fit', width: 800, height: 0, percent: 50, quality: 85 }, sampleFiles: pics,
    help: ['Chọn ảnh, chọn chế độ đổi cỡ.', '“Vừa khung” chỉ cần nhập chiều rộng hoặc cao tối đa; ảnh không bị méo.', S],
  }),
  'image-format-converter': serverSpec('/api/files/image-convert', [imgs, { name: 'target', label: 'Chuyển sang', type: 'select', half: true, options: [{ value: 'webp', label: 'WebP' }, { value: 'jpg', label: 'JPG' }, { value: 'png', label: 'PNG' }] }, q(85)], {
    defaults: { target: 'webp', quality: 85 }, sampleFiles: pics, help: ['Chọn ảnh và định dạng đích.', 'PNG trong suốt chuyển sang JPG sẽ được nền trắng.', S],
  }),
  'pdf-merger': serverSpec('/api/files/pdf-merge', [fileF(true, 'Các file PDF (theo thứ tự ghép)', '.pdf')], {
    sampleFiles: [{ label: 'PDF mẫu A', href: 'sample_a.pdf' }, { label: 'PDF mẫu B', href: 'sample_b.pdf' }], help: ['Chọn từ 2 file PDF; thứ tự chọn là thứ tự ghép.', 'PDF có mật khẩu sẽ được báo lỗi rõ ràng.', 'File gửi tới backend, tự xóa sau khi xử lý.'],
  }),
  'pdf-splitter': serverSpec('/api/files/pdf-split', [fileF(false, 'File PDF', '.pdf'),
    { name: 'mode', label: 'Cách tách', type: 'select', options: [{ value: 'extract', label: 'Trích các trang chọn vào một PDF' }, { value: 'ranges', label: 'Mỗi khoảng trang thành một PDF (ZIP)' }, { value: 'each', label: 'Mỗi trang một PDF (ZIP)' }] },
    { name: 'pages', label: 'Trang cần tách', type: 'text', placeholder: '1-3, 5, 8-', hint: 'Ví dụ: 1-3, 5, 8- (8- nghĩa là từ trang 8 tới hết).', showIf: (v) => v.mode !== 'each' }], {
    defaults: { mode: 'extract', pages: '1-2' }, sample: { pages: '1-2', mode: 'extract' }, sampleFiles: [{ label: 'PDF mẫu (4 trang)', href: 'sample_a.pdf' }],
    help: ['Chọn PDF, chọn cách tách và nhập các trang.', 'Trang nằm ngoài phạm vi sẽ báo rõ số trang tối đa của file.', 'File gửi tới backend, tự xóa sau khi xử lý.'],
  }),
  'metadata-viewer': {
    fields: [{ name: 'file', label: 'Ảnh', type: 'file', accept: IMG }],
    sampleFiles: pics, actionLabel: 'Đọc metadata', live: false,
    help: ['Chọn ảnh – việc đọc EXIF chạy 100% trên trình duyệt, ảnh không rời khỏi máy bạn.', 'Ảnh đã bị xóa EXIF (ví dụ ảnh gửi qua chat) sẽ chỉ hiện thông tin cơ bản.'],
    run: async (v) => {
      const f: File | null = v.file
      if (!f) throw new Error('Hãy chọn một ảnh.')
      const image = new Image()
      const url = URL.createObjectURL(f)
      try {
        image.src = url
        await image.decode()
      } catch {
        throw new Error('Không đọc được ảnh. Hãy chọn ảnh hợp lệ ở định dạng JPG, PNG, WebP, BMP hoặc GIF.')
      } finally {
        URL.revokeObjectURL(url)
      }
      const dim = { w: image.naturalWidth, h: image.naturalHeight }
      let exif: Record<string, any> | undefined
      try { exif = await exifr.parse(f, { translateValues: true, reviveValues: true }) } catch { /* không có EXIF */ }
      const rows: any[][] = [['Tên file', f.name], ['Dung lượng', fmtBytes(f.size)], ['Loại MIME', f.type || '—'], ['Chỉnh sửa lần cuối', new Date(f.lastModified).toLocaleString('vi-VN')]]
      rows.push(['Kích thước', `${dim.w} × ${dim.h} px (${((dim.w * dim.h) / 1e6).toFixed(2)} MP)`])
      const warnings: string[] = []
      if (exif) for (const [k, val] of Object.entries(exif)) { if (val instanceof Uint8Array || (typeof val === 'object' && val && !(val instanceof Date) && !Array.isArray(val))) continue; rows.push([k, val instanceof Date ? val.toLocaleString('vi-VN') : Array.isArray(val) ? val.join(', ') : String(val)]) }
      else warnings.push('Ảnh không chứa EXIF (hoặc đã bị xóa) – chỉ hiển thị thông tin cơ bản.')
      return { warnings, stats: [['Kích thước', `${dim.w}×${dim.h}`], ['Dung lượng', fmtBytes(f.size)], ['Trường EXIF', String(exif ? Object.keys(exif).length : 0)]], tables: [{ title: 'Thông tin ảnh / EXIF', columns: ['Trường', 'Giá trị'], rows, total: rows.length }] }
    },
  },
}
