import { HttpStatus } from '@nestjs/common';

export const PUBLICATION_ERRORS = {
  VERSION_NOT_FOUND: {
    status: HttpStatus.NOT_FOUND,
    code: 'PROGRAM_VERSION_NOT_FOUND',
    message: 'Không tìm thấy phiên bản của chương trình này.',
  },
  PROGRAM_NOT_FOUND: {
    status: HttpStatus.NOT_FOUND,
    code: 'PROGRAM_NOT_FOUND',
    message: 'Không tìm thấy chương trình đào tạo.',
  },
  PDF_EXPORT_NOT_FOUND: {
    status: HttpStatus.NOT_FOUND,
    code: 'PDF_EXPORT_NOT_FOUND',
    message: 'Không tìm thấy yêu cầu xuất PDF.',
  },
  PDF_NOT_READY: {
    status: HttpStatus.CONFLICT,
    code: 'PDF_NOT_READY',
    message: 'File PDF chưa sẵn sàng.',
  },
  PDF_EXPORT_EXPIRED: {
    status: HttpStatus.GONE,
    code: 'PDF_EXPORT_EXPIRED',
    message: 'File PDF đã hết hạn, hãy xuất lại.',
  },
  PDF_FILE_MISSING: {
    status: HttpStatus.NOT_FOUND,
    code: 'PDF_FILE_MISSING',
    message: 'Không tìm thấy tệp PDF đã tạo. Hãy xuất lại.',
  },
  PDF_READ_UNAVAILABLE: {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    code: 'PDF_READ_UNAVAILABLE',
    message: 'Tạm thời không thể đọc tệp PDF. Hãy thử lại sau.',
  },
  PDF_QUEUE_UNAVAILABLE: {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    code: 'PDF_QUEUE_UNAVAILABLE',
    message: 'Dịch vụ xuất PDF tạm thời không khả dụng. Hãy thử lại sau.',
  },
} as const;
