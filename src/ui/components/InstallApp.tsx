import { promptInstall, showInstallHelp, useInstallHelp, useInstallWay } from '../install'

/** Nút "Cài ứng dụng"; tự ẩn khi đã cài hoặc trình duyệt không hỗ trợ. */
export function InstallApp({ onClick }: { onClick?: () => void }) {
  const way = useInstallWay()
  if (!way) return null
  return (
    <button
      type="button"
      className="tb-install"
      onClick={() => {
        onClick?.()
        if (way === 'prompt') void promptInstall()
        else showInstallHelp(true)
      }}
    >
      📲 Cài ứng dụng
    </button>
  )
}

/** Hộp hướng dẫn, dựng một lần ở App để menu tài khoản đóng lại mà hộp vẫn còn. */
export function InstallHelp() {
  const way = useInstallWay()
  if (!useInstallHelp() || !way) return null
  return (
    <div className="tb-modal-backdrop">
      <div className="tb-modal tb-notice" role="dialog" aria-modal="true" aria-label="Cài ứng dụng">
        <h3>Cài ứng dụng</h3>
        {way === 'in-app' ? (
          <p>
            Bạn đang mở web bên trong ứng dụng nhắn tin nên không cài được. Bấm nút ⋯ hoặc ⋮ ở góc màn hình, chọn mở
            bằng trình duyệt (Chrome hoặc Safari), rồi bấm lại nút này.
          </p>
        ) : (
          <>
            <ol>
              <li>Bấm nút <strong>Chia sẻ</strong> (hình vuông có mũi tên lên) của trình duyệt.</li>
              <li>Chọn <strong>Thêm vào MH chính</strong>.</li>
              <li>Bấm <strong>Thêm</strong>.</li>
            </ol>
            <p>Lần đầu mở ứng dụng vừa cài, bạn cần đăng nhập lại.</p>
          </>
        )}
        <div className="tb-actions">
          <button type="button" autoFocus onClick={() => showInstallHelp(false)}>Đã hiểu</button>
        </div>
      </div>
    </div>
  )
}
