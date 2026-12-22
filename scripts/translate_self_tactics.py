# -*- coding: utf-8 -*-
"""Dịch tên 58 chiến pháp tự mang từ chữ Hán sang Hán Việt.

Chỉ đổi `nameVi` khi giá trị hiện tại đúng bằng chữ Hán đã map (idempotent:
chạy lại không làm gì). Giữ nguyên nameCn, needsReview và mọi trường khác.
"""
import json
import sys
import io

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8")

PATH = "data/tactics.json"

# id -> (chữ Hán nguồn, Hán Việt đích). Nguồn phải khớp nameVi hiện tại mới đổi.
MAP = {
    "self-gia-cat-luong": ("草船借箭", "Thảo Thuyền Tá Tiễn"),
    "self-chu-du": ("临机制胜", "Lâm Cơ Chế Thắng"),
    "self-ma-sieu": ("纵马横枪", "Túng Mã Hoành Thương"),
    "self-trieu-van": ("七进七出", "Thất Tiến Thất Xuất"),
    "self-quan-vu": ("威震华夏", "Uy Chấn Hoa Hạ"),
    "self-truong-phi": ("万人之敌", "Vạn Nhân Chi Địch"),
    "self-truong-giac": ("黄天当立", "Hoàng Thiên Đương Lập"),
    "self-ton-thuong-huong": ("弓腰姬", "Cung Yêu Cơ"),
    "self-lu-bo": ("骁勇无前", "Kiêu Dũng Vô Tiền"),
    "self-hoang-trung": ("定军扬威", "Định Quân Dương Uy"),
    "self-quach-gia": ("算无遗策", "Toán Vô Di Sách"),
    "self-dong-trac": ("权倾朝野", "Quyền Khuynh Triều Dã"),
    "self-vien-thieu": ("合聚群雄", "Hợp Tụ Quần Hùng"),
    "self-dieu-thuyen": ("闭月", "Bế Nguyệt"),
    "self-tao-thao": ("乱世奸雄", "Loạn Thế Gian Hùng"),
    "self-ton-quyen": ("虎踞江东", "Hổ Cứ Giang Đông"),
    "self-hoang-cai": ("苦肉计", "Khổ Nhục Kế"),
    "self-dai-kieu": ("国色", "Quốc Sắc"),
    "self-luu-bi": ("携民渡江", "Huề Dân Độ Giang"),
    "self-ton-sach": ("制霸江东", "Chế Bá Giang Đông"),
    "self-ha-hau-uyen": ("神速奔袭", "Thần Tốc Bôn Tập"),
    "self-trinh-duc": ("勇冠贲育", "Dũng Quán Bôn Dục"),
    "self-truong-cap": ("大破街亭", "Đại Phá Nhai Đình"),
    "self-truong-bao": ("妖风大作", "Yêu Phong Đại Tác"),
    "self-bang-duc": ("陷阵蹈难", "Hãm Trận Đạo Nạn"),
    "self-thai-su-tu": ("弦无虚发", "Huyền Vô Hư Phát"),
    "self-ly-nho": ("鸩饮毒弑", "Trấm Ẩm Độc Thí"),
    "self-lu-mong": ("白衣渡江", "Bạch Y Độ Giang"),
    "self-cam-ninh": ("锦帆渠魁", "Cẩm Phàm Cừ Khôi"),
    "self-dien-vi": ("古之恶来", "Cổ Chi Ác Lai"),
    "self-ha-hau-don": ("刚烈", "Cương Liệt"),
    "self-tu-thinh": ("百里疑城", "Bách Lý Nghi Thành"),
    "self-trinh-pho": ("兴王定霸", "Hưng Vương Định Bá"),
    "self-chu-thuong": ("忠烈勇武", "Trung Liệt Dũng Vũ"),
    "self-tao-nhan": ("固镇襄樊", "Cố Trấn Tương Phàn"),
    "self-dang-ngai": ("屯田令", "Đồn Điền Lệnh"),
    "self-hoang-nguyet-anh": ("木牛流马", "Mộc Ngưu Lưu Mã"),
    "self-thai-van-co": ("悲愤诗", "Bi Phẫn Thi"),
    "self-lo-tuc": ("划湘分荆", "Hoạch Tương Phân Kinh"),
    "self-tieu-kieu": ("天香", "Thiên Hương"),
    "self-hoa-da": ("麻沸散", "Ma Phí Tán"),
    "self-hua-chu": ("裸衣血战", "Khỏa Y Huyết Chiến"),
    "self-truong-lieu": ("风袭逍遥", "Phong Tập Tiêu Dao"),
    "self-vu-cam": ("持军毅重", "Trì Quân Nghị Trọng"),
    "self-tu-hoang": ("长驱直入", "Trường Khu Trực Nhập"),
    "self-tuan-uc": ("建计举人", "Kiến Kế Cử Nhân"),
    "self-chan-co": ("流风回雪", "Lưu Phong Hồi Tuyết"),
    "self-trau-thi": ("顾盼生姿", "Cố Phán Sinh Tư"),
    "self-ton-kien": ("武烈破虏", "Vũ Liệt Phá Lỗ"),
    "self-nhan-luong": ("膂力过人", "Lữ Lực Quá Nhân"),
    "self-van-xu": ("交锋震威", "Giao Phong Chấn Uy"),
    "self-hoa-hung": ("耀武扬威", "Diệu Vũ Dương Uy"),
    "self-tu-thu": ("折节学问", "Chiết Tiết Học Vấn"),
    "self-quan-binh": ("龙吟四海", "Long Ngâm Tứ Hải"),
    "self-tao-chan": ("渊然难测", "Uyên Nhiên Nan Trắc"),
    "self-chu-thai": ("不屈意志", "Bất Khuất Ý Chí"),
    "self-tuan-du": ("十二奇策", "Thập Nhị Kỳ Sách"),
    "self-gia-hu": ("诡道玄机", "Quỷ Đạo Huyền Cơ"),
}


def main():
    with open(PATH, encoding="utf-8") as f:
        data = json.load(f)

    by_id = {t["id"]: t for t in data}
    changed, skipped, mismatch = [], [], []

    for tid, (src_cn, han_viet) in MAP.items():
        t = by_id.get(tid)
        if t is None:
            mismatch.append((tid, "KHÔNG CÓ id"))
            continue
        cur = t.get("nameVi", "")
        if cur == han_viet:
            skipped.append(tid)  # đã dịch rồi
        elif cur == src_cn:
            t["nameVi"] = han_viet
            changed.append((tid, src_cn, han_viet))
        else:
            # nameVi hiện tại không phải chữ Hán nguồn mong đợi — KHÔNG đụng.
            mismatch.append((tid, f"nameVi hiện={cur!r} (mong {src_cn!r})"))

    if mismatch:
        print("CẢNH BÁO — không khớp, KHÔNG đổi:")
        for tid, why in mismatch:
            print("  ", tid, why)

    if "--write" in sys.argv:
        with open(PATH, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
            f.write("\n")
        print(f"ĐÃ GHI: đổi {len(changed)}, bỏ qua (đã dịch) {len(skipped)}, không khớp {len(mismatch)}")
    else:
        print(f"[DRY RUN] sẽ đổi {len(changed)}, bỏ qua {len(skipped)}, không khớp {len(mismatch)}")
        for tid, cn, hv in changed[:5]:
            print("   ", tid, cn, "->", hv)

    # Thất bại nếu còn mismatch (an toàn).
    return 1 if mismatch else 0


if __name__ == "__main__":
    sys.exit(main())
