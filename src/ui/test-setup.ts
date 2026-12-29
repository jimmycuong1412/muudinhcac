import '@testing-library/jest-dom/vitest'
import { afterEach } from 'vitest'

// Nhiều trang nhớ lựa chọn trên trình duyệt; không để test này ảnh hưởng test sau.
afterEach(() => localStorage.clear())
