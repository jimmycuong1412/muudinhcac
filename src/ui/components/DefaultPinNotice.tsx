/** Lời nhắc hiện một lần, ngay sau khi tạo profile: tài khoản đang dùng mã PIN mặc định. */
export function DefaultPinNotice({ onChangePin, onClose }: { onChangePin: () => void; onClose: () => void }) {
  return (
    <div className="tb-modal-backdrop">
      <div className="tb-modal tb-notice" role="dialog" aria-modal="true" aria-label="Đã tạo profile">
        <h3>Đã tạo profile</h3>
        <p>
          Mã PIN mặc định của bạn là <strong>1234</strong>.
        </p>
        <p>Ai biết tên bạn cũng đăng nhập được bằng mã này, nên hãy đổi mã PIN ngay.</p>
        <div className="tb-actions">
          <button type="button" autoFocus onClick={onChangePin}>Đổi mã PIN</button>
          <button type="button" onClick={onClose}>Để sau</button>
        </div>
      </div>
    </div>
  )
}
