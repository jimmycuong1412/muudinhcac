// Áp dụng bản dịch Việt cho mô tả chiến pháp / liên kết (idempotent).
// Bản gốc tiếng Trung được giữ trong effectMinCn / effectMaxCn (chiến pháp) và effectCn (liên kết)
// để validateData so sánh dãy số. Tên (nameVi) KHÔNG dịch ở đây.
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const DIR = dirname(fileURLToPath(import.meta.url))
const load = (n) => JSON.parse(readFileSync(resolve(DIR, '..', 'data', n), 'utf8'))
const save = (n, v) => writeFileSync(resolve(DIR, '..', 'data', n), JSON.stringify(v, null, 2) + '\n')

// Thứ tự = thứ tự xuất hiện duy nhất của [effectMin, effectMax] trong tactics.json gốc.
const TACTIC_VI = [
/*0*/ 'Công tâm của bản thân tăng 12%-13.3%; khi bản thân gây hoặc chịu sát thương, có 50% xác suất gây 40%-44.4% sát thương mưu lược lên một mục tiêu ngẫu nhiên của địch, mỗi hồi hợp kích hoạt tối đa 5 lần',
/*1*/ 'Trong chiến đấu, khi toàn bộ hai bên bị gán trạng thái bất thường, có 70% xác suất kích hoạt Chế Thắng: lập tức gây 30%-33.3% sát thương mưu lược lên hai địch ngẫu nhiên. Mỗi hồi hợp Chế Thắng kích hoạt tối đa 4 lần. Sau khi tích lũy kích hoạt Chế Thắng 4 lần, hồi binh lực cho toàn quân ta (tỉ lệ hồi phục 20%-22.2%, chịu ảnh hưởng của trí lực)',
/*2*/ 'Tăng 22.5%-25% tỉ lệ hội tâm cho bản thân; sau khi gây sát thương hội tâm, tung Truy Thương lên mục tiêu: gây 1 lần 30%-33.3% sát thương binh nhận bỏ qua thống soái (không thể hội tâm). Nếu mục tiêu mang trạng thái tiêu cực, sát thương Truy Thương tăng 20%, mỗi hồi hợp Truy Thương kích hoạt tối đa 5 lần',
/*3*/ 'Tăng 17.5%-19.4% tỉ lệ né tránh cho bản thân; sau khi né thành công kích hoạt Long Đảm: lập tức gây 45%-50% sát thương binh nhận lên hai địch ngẫu nhiên, hệ số sát thương của lần Long Đảm tiếp theo trong hồi hợp hiện tại giảm 5-5.5%%. Long Đảm mỗi hồi hợp kích hoạt tối đa 7 lần',
/*4*/ 'Tăng 4% tỉ lệ phát động chiến pháp chủ động cho bản thân, mỗi có 1 địch mang trạng thái úy cụ tăng thêm 3％, kéo dài 2 hồi hợp. Sau đó gây 80% sát thương binh nhận lên toàn bộ quân địch, nếu mục tiêu mang trạng thái khống chế thì khiến mục tiêu đào ngũ (chịu ảnh hưởng của võ lực)',
/*5*/ 'Gây 70% sát thương binh nhận lên toàn bộ quân địch, và với địch đang mang trạng thái úy cụ có 30% xác suất gây chấn nhiếp, kéo dài 1 hồi hợp. Với địch chưa mang úy cụ thì gán úy cụ, kéo dài 2 hồi hợp',
/*6*/ 'Chuẩn bị 1 hồi hợp, gây 150%-166.6% sát thương mưu lược lên toàn bộ quân địch, mục tiêu mỗi có thêm một trạng thái tiêu cực thì hệ số sát thương mưu lược tăng 15%-16.6%, tối đa cộng dồn 3 lần, đồng thời giúp bản thân nhận Hoàng Thiên: khi phát động chiến pháp chuẩn bị, có 25%-27.7% xác suất bỏ qua 1 hồi hợp chuẩn bị, kéo dài 4 hồi hợp',
/*7*/ 'Sau khi đánh thường, gây 160%-177.7% sát thương binh nhận lên một mục tiêu ngẫu nhiên của địch, mỗi có 1 địch khác giới tính thì hệ số sát thương lần đó tăng 15%-16.6%, có 75% xác suất ưu tiên chọn mục tiêu hàng sau',
/*8*/ 'Cùng toàn bộ quân địch đánh thường lẫn nhau 1 lần (trong quá trình này bản thân miễn nhiễm trạng thái tước khí giới). Nếu võ lực của bản thân cao hơn mục tiêu thì gây thêm 50%-55.5% sát thương binh nhận',
/*9*/ 'Sau khi đánh thường, làm giảm 12-13.3 điểm tiên công và võ lực của mục tiêu bị đánh (chịu ảnh hưởng của võ lực), kéo dài 2 hồi hợp. Sau đó gây 90%-100% sát thương binh nhận lên địch đang mang trạng thái tiêu cực',
/*10*/ 'Khi bắt đầu chiến đấu, tăng 3%-3.3% tỉ lệ phát động chiến pháp chủ động cho bản thân và đồng minh có trí lực cao nhất. Sau khi bản thân phát động chiến pháp chủ động thành công, có 30%-33.3% xác suất phát động thêm một lần nữa (chiến pháp chuẩn bị không cần chuẩn bị lại)',
/*11*/ 'Mỗi hồi hợp khi hành động, đoạt 10 điểm thống soái của toàn bộ hai bên, và gây 30% sát thương binh nhận và mưu lược lên toàn bộ quân địch (chịu thêm ảnh hưởng của thống soái); lượng thống soái đoạt được sẽ trả lại khi hồi hợp kết thúc, hiệu quả đoạt giảm 10% mỗi hồi hợp',
/*12*/ 'Mỗi hồi hợp khi hành động, khiến đơn vị quân ta có võ lực/trí lực/tiên công cao nhất lần lượt gây 37.5% sát thương binh nhận và mưu lược lên đơn vị địch có võ lực/trí lực/tiên công thấp nhất',
/*13*/ 'Sát thương bản thân nhận từ người khác giới giảm 12.5%-13.8% (chịu ảnh hưởng của thuộc tính cao nhất). Cuối mỗi hồi hợp, khiến đồng minh có võ lực cao nhất tăng 7.5%-8.3% sát thương binh nhận, và gây 1 lần 22.5%-25% sát thương binh nhận bỏ qua thống soái lên mục tiêu từng gây sát thương cho Điêu Thuyền trong hồi hợp này (không thể hội tâm)',
/*14*/ 'Khi bắt đầu chiến đấu, khiến toàn quân ta chịu sát thương giảm 7%-7.7% (chịu ảnh hưởng của trí lực), nhận 3%-3.3% phản chiến và công tâm (chịu ảnh hưởng của trí lực). Đơn vị quân ta có thống soái cao nhất, mỗi lần chịu sát thương có 15%-16.6% xác suất hồi binh lực cho bản thân (tỉ lệ hồi phục 20%-22.2%, chịu ảnh hưởng của trí lực và thống soái)',
/*15*/ 'Bản thân mỗi học một chiến pháp chủ động, toàn quân ta tăng 3.5%-3.8% tỉ lệ phát động chiến pháp chủ động, chịu sát thương binh nhận giảm 2.5%-2.7%; bản thân mỗi học một chiến pháp không phải chủ động, toàn quân ta tăng 14%-15.5% tỉ lệ liên kích, chịu sát thương mưu lược giảm 2.5%-2.7% (hiệu quả tăng cho bản thân chịu ảnh hưởng của thuộc tính cao nhất)',
/*16*/ 'Bản thân chịu sát thương giảm 15%-16.6% (chịu ảnh hưởng của thống soái), kéo dài 2 hồi hợp. Khiến đồng minh có trí lực cao nhất gây 30%-33.3% sát thương binh nhận lên bản thân, gây 110%-122.2% sát thương mưu lược lên hai địch ngẫu nhiên, và gán hỏa công, kéo dài 2 hồi hợp',
/*17*/ 'Đầu mỗi hồi hợp, hai địch ngẫu nhiên chịu sát thương tăng 10%, hồi binh lực cho hai đơn vị quân ta ngẫu nhiên (tỉ lệ hồi phục 90%, chịu ảnh hưởng của trí lực)',
/*18*/ 'Khi bắt đầu chiến đấu, tăng 9 điểm thống soái cho toàn quân ta (chịu ảnh hưởng của trí lực); cuối mỗi hồi hợp, hồi binh lực cho toàn quân ta (tỉ lệ hồi phục 50%, chịu ảnh hưởng của trí lực), sau đó giải trừ 1 trạng thái tiêu cực của đơn vị quân ta có binh lực thấp nhất và hồi thêm 1 lần cho đơn vị đó (tỉ lệ hồi phục 45%, chịu ảnh hưởng của trí lực)',
/*19*/ 'Gây 100% sát thương binh nhận lên hai địch ngẫu nhiên (khi bản thân ở hàng sau, hệ số binh nhận tăng 25％), và hồi binh lực cho bản thân (tỉ lệ hồi phục 50%, chịu thêm ảnh hưởng của võ lực; khi bản thân ở hàng trước, hệ số hồi phục tăng 15%, chịu ảnh hưởng của trí lực)',
/*20*/ 'Mỗi hồi hợp khi hành động, võ lực bản thân tăng, giá trị tăng bằng 20%-22.2% tiên công, kéo dài 1 hồi hợp. Nếu khi phán định tiên công bản thân đứng đầu, nhận hiệu quả thần tốc 1 hồi hợp: sát thương gây ra và tỉ lệ hội tâm tăng 12.5%-13.8%',
/*21*/ 'Gây 180%-200% sát thương mưu lược lên một mục tiêu ngẫu nhiên của địch, nếu mục tiêu ở hàng trước thì khiến mục tiêu đào ngũ (chịu ảnh hưởng của trí lực)',
/*22*/ 'Tăng 2.5%-2.7% phá giáp cho bản thân, kéo dài đến hết trận, cộng dồn tối đa 4 lần. Sau đó gây 110%-122.2% sát thương binh nhận lên hai địch ngẫu nhiên, và có 65% xác suất gán tước khí giới, kéo dài 1 hồi hợp; nếu mục tiêu đã mang tước khí giới thì sát thương lần đó tăng 30%',
/*23*/ 'Gây 140%-155.5% sát thương mưu lược lên hai địch ngẫu nhiên, và gán trạng thái yêu thuật và phong bạo, kéo dài 2 hồi hợp; nếu mục tiêu đã mang yêu thuật thì sát thương lần đó tăng 35%',
/*24*/ 'Hồi hợp 3,5 của trận, giảm 15-16.6 điểm thống soái và trí lực của toàn bộ quân địch (chịu ảnh hưởng của võ lực), kéo dài 2 hồi hợp, sau đó gây 170%-188.8% sát thương binh nhận',
/*25*/ 'Đầu mỗi hồi hợp, có 45% xác suất nhận 1 tầng tích lực: sau khi đánh thường thành công có thể tiêu hao toàn bộ tầng tích lực để đánh thường thêm (bỏ qua trạng thái tước khí giới, số lần đánh thường bằng số tầng tích lực). Trước khi bản thân đánh thường, nếu đang bị tước khí giới hoặc không thể đánh thường thì có 45% xác suất nhận 1 tầng tích lực',
/*26*/ 'Gán 1 tầng trạng thái trậm độc lên hai địch ngẫu nhiên, kéo dài 2 hồi hợp, và khiến hai đồng đội nhận Trậm Thí 2 hồi hợp: sau khi gây sát thương binh nhận hoặc mưu lược lên mục tiêu mang trậm độc, có 25%-27.7% xác suất tăng thêm 1 tầng trậm độc cho mục tiêu',
/*27*/ 'Gây 80%-88.8% sát thương mưu lược lên hai địch ngẫu nhiên, và gán đoạn lương, kéo dài 2 hồi hợp; nếu mục tiêu đã ở trạng thái đoạn lương thì gây thêm 40%-44.4% sát thương mưu lược lên mục tiêu',
/*28*/ 'Sát thương đánh thường tăng 70%-77.7%, trước khi đánh thường tăng 5-5.5 điểm võ lực cho bản thân, kéo dài 2 hồi hợp, cộng dồn tối đa 4 lần',
/*29*/ 'Tỉ lệ phản kích của bản thân tăng 30%-33.3%; sau khi bản thân chịu sát thương, tăng 10%-11.1% sát thương phản kích và 10-11.1 điểm thống soái cho bản thân, kéo dài 2 hồi hợp, cộng dồn tối đa 5 lần',
/*30*/ 'Sau khi bản thân chịu sát thương, có 20%-22.2% xác suất gây 40%-44.4% sát thương binh nhận lên nguồn gây sát thương (chịu thêm ảnh hưởng của thống soái), và khiến nó gây sát thương giảm 15%-16.6%, kéo dài 2 hồi hợp',
/*31*/ '4 hồi hợp đầu của trận, trước khi chịu sát thương, toàn quân ta có 12.5%-13.8% xác suất (chịu ảnh hưởng của thống soái) nhận 1 tầng chống đỡ; đầu hồi hợp 4, thống soái bản thân tăng 20-22.2 điểm, và gán trạng thái hồng thủy lên toàn bộ quân địch, kéo dài 2 hồi hợp',
/*32*/ 'Sau khi toàn quân ta gây sát thương binh nhận có 60% xác suất hồi binh lực (tỉ lệ hồi phục 20%-22.2%, chịu ảnh hưởng của trí lực và thống soái); sau khi gây sát thương mưu lược có 60% xác suất khiến bản thân chịu sát thương giảm 7%-7.7%, kéo dài 2 hồi hợp, cộng dồn tối đa 2 lần',
/*33*/ 'Mỗi hồi hợp khi hành động hồi binh lực cho bản thân (tỉ lệ hồi phục 100%-111.1%, chịu ảnh hưởng của trí lực và thống soái), có 20%-22.2% xác suất gán trạng thái khiêu khích và úy cụ lên hai địch ngẫu nhiên, kéo dài 2 hồi hợp',
/*34*/ 'Hồi hợp lẻ, sát thương bản thân chịu từ hàng sau giảm 15%-16.6% (chịu ảnh hưởng của thống soái), từ hàng trước giảm 7.5%-8.3% (chịu ảnh hưởng của thống soái). Đầu hồi hợp chẵn có 37.5%-41.6% xác suất gán kỹ cùng lên hai địch ngẫu nhiên, kéo dài 1 hồi hợp, xác suất của mỗi mục tiêu được phán định độc lập',
/*35*/ '3 hồi hợp đầu của trận, sát thương gây ra của hai bên giảm 17.5%-19.4%. Đầu mỗi hồi hợp, hiệu quả hồi phục toàn quân ta nhận tăng 10%, có thể cộng dồn, sau đó hồi binh lực cho toàn quân ta (tỉ lệ hồi phục 50%-55.5%, chịu ảnh hưởng của trí lực)',
/*36*/ 'Đầu hồi hợp lẻ, tăng 12.5%-13.8% sát thương gây ra cho toàn quân ta (chịu ảnh hưởng của trí lực), kéo dài đến hết hồi hợp. Đầu hồi hợp chẵn, hồi binh lực cho toàn quân ta (tỉ lệ hồi phục 110%-122.2%, chịu ảnh hưởng của trí lực)',
/*37*/ 'Hồi binh lực cho đơn vị quân ta có binh lực thấp nhất và đơn vị có thống soái cao nhất (tỉ lệ hồi phục 90%, chịu ảnh hưởng của trí lực), và gán 1 tầng chống đỡ. Nếu mục tiêu đã mang trạng thái chống đỡ thì hồi thêm binh lực (tỉ lệ hồi phục 3%, chịu ảnh hưởng của trí lực)',
/*38*/ 'Gán tước khí giới lên 4 mục tiêu ngẫu nhiên của hai bên, kéo dài 1 hồi hợp. Nếu chọn trúng mục tiêu phe ta thì khiến mục tiêu chịu sát thương giảm 10%-11.1% (chịu ảnh hưởng của trí lực), kéo dài 1 hồi hợp; nếu chọn trúng mục tiêu phe địch thì khiến mục tiêu chịu sát thương tăng 10%-11.1% (chịu ảnh hưởng của trí lực), kéo dài 1 hồi hợp',
/*39*/ 'Gán suy nhược lên hai địch ngẫu nhiên, kéo dài 1 hồi hợp. Hồi binh lực cho hai đơn vị quân ta ngẫu nhiên (tỉ lệ hồi phục 125%-138.8%, chịu ảnh hưởng của trí lực)',
/*40*/ 'Cuối hồi hợp, khiến đơn vị quân ta có binh lực thấp nhất chịu sát thương giảm 8%-8.8% (chịu ảnh hưởng của trí lực), gán tỉnh táo cho đơn vị đó, kéo dài 1 hồi hợp. Và hồi binh lực cho nó (tỉ lệ hồi phục 120%-133.3%, chịu ảnh hưởng của trí lực)',
/*41*/ 'Khi bắt đầu chiến đấu, tiên công và võ lực của bản thân tăng 10-11.1 điểm, tỉ lệ liên kích tăng 50%-55.5%, thống soái giảm 15 điểm',
/*42*/ 'Phá giáp tăng 10%-11.1%. Đầu mỗi hồi hợp có 60% xác suất (chịu ảnh hưởng của binh lực đã mất) nhận trạng thái tỉnh táo 1 hồi hợp. Nếu bản thân ở hàng trước, sau khi gây sát thương thì gây 25%27.7% sát thương truyền lên một mục tiêu ngẫu nhiên của địch, ưu tiên chọn mục tiêu hàng sau',
/*43*/ 'Thống soái bản thân tăng 15-16.6 điểm; lần đầu chịu sát thương mỗi hồi hợp, khiến hai địch ngẫu nhiên chịu sát thương tăng 4%-4.4% (chịu ảnh hưởng của thống soái), và có 30%-33.3% xác suất khiến kẻ tấn công bị tước khí giới, kéo dài 2 hồi hợp',
/*44*/ 'Gây 175%-194.4% sát thương binh nhận lên một mục tiêu ngẫu nhiên của địch, và gán kỹ cùng, kéo dài 1 hồi hợp; nếu mục tiêu đã mang kỹ cùng hoặc là địch có binh lực thấp nhất thì giá trị sát thương lần đó tăng 30%',
/*45*/ 'Kỳ mưu và khán phá của toàn quân ta tăng 7.5%-8.3% (chịu ảnh hưởng của trí lực). Hiệu quả hồi phục do bản thân tạo ra có 17.5%-19.4% xác suất (chịu ảnh hưởng của kỳ mưu) kích hoạt gấp đôi hiệu quả hồi phục',
/*46*/ 'Đầu mỗi hồi hợp, hồi binh lực cho bản thân (tỉ lệ hồi phục 70%-77.7%, chịu ảnh hưởng của trí lực), và khiến một đồng đội ngẫu nhiên (ưu tiên hàng sau) nhận Lạc Thần 1 hồi hợp: hồi binh lực cho bản thân (tỉ lệ hồi phục 70%-77.7%, chịu ảnh hưởng của trí lực), sát thương gây ra tăng 12.5%-13.8%, lần sát thương không phải đánh thường đầu tiên sau khi nhận Lạc Thần chắc chắn kích hoạt hội tâm và kỳ mưu',
/*47*/ 'Khi bắt đầu chiến đấu, toàn quân ta nhận Cố Phán: sát thương phải chịu, sát thương chiến pháp truy kích, sát thương chiến pháp chủ động giảm 8%-8.8%. Sau khi Trâu Thị chịu sát thương binh nhận có 60% xác suất khiến hiệu quả Cố Phán của toàn quân ta giảm 1%-1.1%, giảm tối đa 8 lần. Từ hồi hợp 4, mỗi hồi hợp hồi binh lực cho hai đơn vị quân ta ngẫu nhiên (tỉ lệ hồi phục 70%-77.7%, chịu ảnh hưởng của trí lực)',
/*48*/ 'Giảm 20-22.2 điểm thống soái của một mục tiêu ngẫu nhiên của địch (chịu ảnh hưởng của giá trị cao nhất giữa võ lực hoặc thống soái), kéo dài 2 hồi hợp, và gây 125%-138.8% sát thương binh nhận; nếu thống soái mục tiêu thấp hơn bản thân thì gán thêm chấn nhiếp, kéo dài 1 hồi hợp, cao hơn bản thân thì hiệu quả giảm thống soái tăng 50%',
/*49*/ 'Sau khi đánh thường, gây 75%-83.3% sát thương binh nhận lên mục tiêu đang bị tấn công, nếu võ lực mục tiêu thấp hơn bản thân thì gây thêm 35%-38.8% sát thương binh nhận',
/*50*/ 'Sau khi đánh thường, nhận trạng thái tất trúng, kéo dài 2 hồi hợp, sau đó gây 140%-155.5% sát thương binh nhận lên địch có binh lực thấp nhất',
/*51*/ 'Tự gán kỹ cùng 2 hồi hợp cho bản thân, gây 125%-138% sát thương binh nhận lên một mục tiêu ngẫu nhiên của địch và đánh thường 1 lần (bỏ qua trạng thái tước khí giới)',
/*52*/ 'Gây 110%-122.2% sát thương mưu lược và binh nhận lên một mục tiêu ngẫu nhiên của địch. Nếu võ lực mục tiêu lớn hơn trí lực thì gán tước khí giới, ngược lại thì gán kỹ cùng, kéo dài 1 hồi hợp',
/*53*/ 'Sau khi bản thân gây sát thương binh nhận có 37.5%-41.6% xác suất kích hoạt Long Ngâm: gán úy cụ lên mục tiêu, kéo dài 2 hồi hợp, nếu mục tiêu đã ở trạng thái úy cụ thì thay vào đó gây 50%-55.5% sát thương binh nhận lên nó. Mỗi hồi hợp Long Ngâm kích hoạt tối đa 4 lần',
/*54*/ 'Sau khi chịu sát thương, nếu là sát thương binh nhận thì bản thân chịu sát thương binh nhận giảm 5%, ngược lại bản thân chịu sát thương mưu lược giảm 5%, có thể kích hoạt 5 lần',
/*55*/ '',
/*56*/ 'Khi đồng đội sắp chịu sát thương vượt quá 10% binh lực hiện tại, có 40% xác suất (chịu ảnh hưởng của thống soái) gánh sát thương này thay đồng đội, mỗi hồi hợp mỗi đồng đội tối đa 3 lần, sát thương gánh giảm 25% (chịu ảnh hưởng của thống soái). Khi bản thân sắp tử trận mà còn đồng đội sống sót, có 50%-55.5% xác suất kích hoạt Bất Khuất: miễn nhiễm 1 lần sát thương chí mạng. Mỗi lần kích hoạt Bất Khuất xong, xác suất kích hoạt lần sau giảm 5%-5.5%',
/*57*/ 'Khi đồng đội sắp chịu sát thương vượt quá 10% binh lực hiện tại, có 44.4% xác suất (chịu ảnh hưởng của thống soái) gánh sát thương này thay đồng đội, mỗi hồi hợp mỗi đồng đội tối đa 3 lần, sát thương gánh giảm 27.7% (chịu ảnh hưởng của thống soái). Khi bản thân sắp tử trận mà còn đồng đội sống sót, có 50%-55.5% xác suất kích hoạt Bất Khuất: miễn nhiễm 1 lần sát thương chí mạng. Mỗi lần kích hoạt Bất Khuất xong, xác suất kích hoạt lần sau giảm 5%-5.5%',
/*58*/ 'Với 2-3 địch ngẫu nhiên, gây 110%一122.2% sát thương mưu lược, và gán 1 trạng thái bất thường ngẫu nhiên (ưu tiên trạng thái chưa mang)',
/*59*/ 'Đầu mỗi hồi hợp có 90% xác suất gán hỗn loạn lên một mục tiêu địch ngẫu nhiên và một đồng đội, kéo dài 2 hồi hợp; nếu mục tiêu địch đã mang hỗn loạn thì gây thêm 150%-166.6% sát thương mưu lược, nếu mục tiêu đồng minh đã mang hỗn loạn thì hồi thêm binh lực cho nó và bản thân (tỉ lệ hồi phục 55%-61.1%, chịu ảnh hưởng của trí lực). Sát thương toàn quân ta gây ra cho bản thân và đồng minh giảm 30%-33.3%',
]

// Bản dịch liên kết: khoá = bản gốc tiếng Trung.
const BOND_VI = {
  '部队中缘分武将谋略伤害提升8%': 'Võ tướng có duyên trong đội tăng 8% sát thương mưu lược',
  '部队中缘分武将受到谋略伤害降低8%': 'Võ tướng có duyên trong đội chịu sát thương mưu lược giảm 8%',
  '部队中缘分武将受到的治疗效果提升8%': 'Võ tướng có duyên trong đội nhận hiệu quả trị liệu tăng 8%',
  '部队中缘分武将主动战法发动率提升4%': 'Võ tướng có duyên trong đội tăng 4% tỉ lệ phát động chiến pháp chủ động',
  '部队中缘分武将获得8%攻心': 'Võ tướng có duyên trong đội nhận 8% công tâm',
  '部队中缘分武将首次受到来自友方的伤害后，受到主动战法伤害降低12%': 'Võ tướng có duyên trong đội, sau lần đầu chịu sát thương từ phe ta, chịu sát thương chiến pháp chủ động giảm 12%',
  '部队中缘分武将追击战法伤害提升8%': 'Võ tướng có duyên trong đội tăng 8% sát thương chiến pháp truy kích',
  '部队中缘分武将会心几率提升10%': 'Võ tướng có duyên trong đội tăng 10% tỉ lệ hội tâm',
  '部队中缘分武将破甲提升6%': 'Võ tướng có duyên trong đội tăng 6% phá giáp',
  '第3回合时，部队中缘分武将行动前驱散自身随机1种负面状态': 'Đến hồi hợp 3, võ tướng có duyên trong đội trước khi hành động giải trừ ngẫu nhiên 1 trạng thái tiêu cực của bản thân',
  '战斗前2回合 ，部队中缘分武将主动战法发动率提升8%': '2 hồi hợp đầu của trận, võ tướng có duyên trong đội tăng 8% tỉ lệ phát động chiến pháp chủ động',
  '战斗前3回合，部队中缘分武将发动准备战法时，有20%概率跳过1回合': '3 hồi hợp đầu của trận, khi võ tướng có duyên trong đội phát động chiến pháp chuẩn bị, có 20% xác suất bỏ qua 1 hồi hợp',
  '部队中缘分武将受到谋略伤害降低6%': 'Võ tướng có duyên trong đội chịu sát thương mưu lược giảm 6%',
  '部队中缘分武将造成伤害提升7%': 'Võ tướng có duyên trong đội gây sát thương tăng 7%',
  '部队中缘分武将倒戈提升10%': 'Võ tướng có duyên trong đội tăng 10% phản chiến',
  '部队中缘分武将受到普通攻击伤害降低12%': 'Võ tướng có duyên trong đội chịu sát thương đánh thường giảm 12%',
  '部队中缘分武将统率提升20点': 'Võ tướng có duyên trong đội tăng 20 điểm thống soái',
  '部队中缘分武将受到伤害降低5%': 'Võ tướng có duyên trong đội chịu sát thương giảm 5%',
  '部队中缘分武将看破提升5%，受到伤害降低4%': 'Võ tướng có duyên trong đội tăng 5% khán phá, chịu sát thương giảm 4%',
  '部队中缘分武将受到谋略伤害降低3%，受到兵刃伤害降低3%': 'Võ tướng có duyên trong đội chịu sát thương mưu lược giảm 3%, chịu sát thương binh nhận giảm 3%',
  '战斗开始时，部队中缘分武将获得2层抵御': 'Khi bắt đầu chiến đấu, võ tướng có duyên trong đội nhận 2 tầng chống đỡ',
  '部队中缘分武将受到伤害降低6%': 'Võ tướng có duyên trong đội chịu sát thương giảm 6%',
  '部队中缘分武将普通攻击伤害提升12%': 'Võ tướng có duyên trong đội tăng 12% sát thương đánh thường',
  '部队中缘分武将武力提升20点': 'Võ tướng có duyên trong đội tăng 20 điểm võ lực',
  '部队中缘分武将统率提升10点，受到伤害降低3%': 'Võ tướng có duyên trong đội tăng 10 điểm thống soái, chịu sát thương giảm 3%',
  '部队中缘分武将智力提升20点': 'Võ tướng có duyên trong đội tăng 20 điểm trí lực',
  '部队中缘分武将最高属性提升15点': 'Võ tướng có duyên trong đội tăng 15 điểm thuộc tính cao nhất',
  '部队中缘分武将普通攻击伤害提升8%': 'Võ tướng có duyên trong đội tăng 8% sát thương đánh thường',
  '战斗第3回合开始时，部队中缘分武将受到主动战法伤害降低12%': 'Đầu hồi hợp 3 của trận, võ tướng có duyên trong đội chịu sát thương chiến pháp chủ động giảm 12%',
  '部队中缘分武将破甲提升5%': 'Võ tướng có duyên trong đội tăng 5% phá giáp',
}

const tactics = load('tactics.json')
const cnOf = (t, k) => t[k + 'Cn'] ?? t[k]
const uniq = [...new Set(tactics.flatMap((t) => [cnOf(t, 'effectMin'), cnOf(t, 'effectMax')]))]
if (uniq.length !== TACTIC_VI.length)
  throw new Error(`Số mô tả duy nhất ${uniq.length} ≠ số bản dịch ${TACTIC_VI.length}`)
const map = new Map(uniq.map((cn, i) => [cn, TACTIC_VI[i]]))
for (const t of tactics) {
  for (const k of ['effectMin', 'effectMax']) {
    const cn = cnOf(t, k)
    t[k + 'Cn'] = cn
    t[k] = map.get(cn)
  }
}
save('tactics.json', tactics)

const bonds = load('bonds.json')
for (const b of bonds) {
  const cn = b.effectCn ?? b.effect
  if (!(cn in BOND_VI)) throw new Error(`Thiếu bản dịch liên kết: ${cn}`)
  b.effectCn = cn
  b.effect = BOND_VI[cn]
}
save('bonds.json', bonds)
console.log(`Đã dịch ${tactics.length} chiến pháp (${uniq.length} mô tả duy nhất), ${bonds.length} liên kết`)
