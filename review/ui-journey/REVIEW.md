# UI Journey Review — ระบบผู้ช่วยครูประถมศึกษา (Elementary Teacher Portal)

## 1. ขอบเขตการรีวิวและลิงก์เปิดใช้งาน Interactive Viewer

- **แอปพลิเคชันที่รีวิว:** `vue-school` (`http://localhost:5179`, Wi-Fi/LAN `http://192.168.7.12:5179`, Backend API `http://localhost:3333`)
- **Interactive UI Journey Canvas (เปิดรันอยู่ตอนนี้):** http://127.0.0.1:43192
  - Deep link จุดเริ่มต้นล็อกอิน: http://127.0.0.1:43192/?node=login
  - Deep link ขั้นตอน Admin อนุมัติครูใหม่: http://127.0.0.1:43192/?node=admin_approve
  - Deep link ตารางคะแนนและตัดเกรด ปพ.5: http://127.0.0.1:43192/?node=grades
- **ไฟล์ผังและ Static Export:**
  - ข้อมูลกราฟ: `./journey.json` (13 โหนดหลัก, 15 เส้นทางเชื่อมโยง, 0 จุดตัดทับ)
  - โฟลเดอร์ Static Viewer แบบออฟไลน์ 100%: `./site/index.html` และ `./site/build-manifest.json`
- **ภาษาและสภาพแวดล้อม:** ภาษาไทย (`th`), Windows + MariaDB 10.0.17 (`SET NAMES utf8mb4`), Vue 3.5 + Vite 6 + Tailwind CSS 3.4.16

---

## 2. สถานะหลักฐานภาพ (Evidence Completeness & Limitations)

แยกสถานะการพัฒนาออกจากความสมบูรณ์ของหลักฐานภาพตามข้อกำหนดของ `ui-journey-review`:

1. **พฤติกรรมที่ยืนยันจากซอร์สโค้ดและ API จริง (`Source & API Confirmed`):**
   - ยืนยัน Flow การสมัครสมาชิก (`POST /api/auth/register` -> `pending_approval: true`), การบล็อกล็อกอินก่อนอนุมัติ (`403 PENDING_APPROVAL`), การอนุมัติโดย Admin (`POST /api/teachers/:id/approve`), การคำนวณเกรด 8 ระดับ (`0–4`) และเปอร์เซ็นต์เวลาเรียน (`< 80%`) ครบทุกเส้นทางโดยไม่ได้แก้ไขโค้ดผลิตภัณฑ์ระหว่างการรีวิว
2. **ภาพหน้าจอจริงครบทั้ง Light & Dark Mode (`18 Verified Captures`):**
   - เพิ่มการรองรับ Dark Mode ใน `vue-school` (`tailwind.config.js`, `stores/theme.js`, `style.css`, ปุ่มสลับธีมใน `App.vue` และ `LoginView.vue`)
   - จับภาพหน้าจอจริงของแอปพลิเคชัน `http://localhost:5179` ที่ขนาด `1280×820` (ภาษาไทย) ครบทั้ง **9 หน้าจอ × 2 ธีม = 18 ภาพ** ไว้ใน `./assets/` และคอมไพล์ลงใน `./site/` เรียบร้อยแล้ว (เข้าสู่ระบบด้วยบัญชีครูตัวอย่าง `kru_malee`)
   - หน้าเว็บ Interactive Canvas (`http://127.0.0.1:43192`) แสดงภาพหน้าจอจริงทุกขั้นตอน และสามารถคลิกที่ภาพเพื่อขยายดูรายละเอียด/สลับธีม Light-Dark ที่มุมขวาบนได้ทันที

### 2.1 ภาพหน้าจอจริงตามเส้นทางผู้ใช้ (Captured Screenshots — Light & Dark Mode, 1280×820)

| ลำดับ | หน้าจอ / สถานะ | เส้นทาง | Light Mode | Dark Mode |
| --- | --- | --- | --- | --- |
| 1 | หน้าเข้าสู่ระบบ | `/login` | ![หน้าเข้าสู่ระบบ (Light)](./assets/01-login-light.png) | ![หน้าเข้าสู่ระบบ (Dark)](./assets/01-login-dark.png) |
| 2 | แท็บสมัครบัญชีครูใหม่ | `/login` (แท็บสมัคร) | ![แท็บสมัครบัญชีครูใหม่ (Light)](./assets/02-register-light.png) | ![แท็บสมัครบัญชีครูใหม่ (Dark)](./assets/02-register-dark.png) |
| 3 | แจ้งเตือนเข้าสู่ระบบไม่สำเร็จ (401) | `/login` (รหัสผิด) | ![เข้าสู่ระบบไม่สำเร็จ (Light)](./assets/03-login-error-light.png) | ![เข้าสู่ระบบไม่สำเร็จ (Dark)](./assets/03-login-error-dark.png) |
| 4 | ภาพรวมห้องเรียนวันนี้ | `/` | ![ภาพรวมห้องเรียนวันนี้ (Light)](./assets/04-dashboard-light.png) | ![ภาพรวมห้องเรียนวันนี้ (Dark)](./assets/04-dashboard-dark.png) |
| 5 | เช็คชื่อรายวัน (One-Tap) | `/attendance` | ![เช็คชื่อรายวัน (Light)](./assets/05-attendance-light.png) | ![เช็คชื่อรายวัน (Dark)](./assets/05-attendance-dark.png) |
| 6 | คะแนนเก็บ & ตัดเกรดอัตโนมัติ 0–4 | `/grades` | ![คะแนนเก็บและตัดเกรด (Light)](./assets/06-grades-light.png) | ![คะแนนเก็บและตัดเกรด (Dark)](./assets/06-grades-dark.png) |
| 7 | ประเมินคุณลักษณะ & พัฒนาการ | `/evaluations` | ![ประเมินคุณลักษณะ (Light)](./assets/07-evaluations-light.png) | ![ประเมินคุณลักษณะ (Dark)](./assets/07-evaluations-dark.png) |
| 8 | จัดการห้องเรียน & นักเรียน | `/students` | ![ห้องเรียนและนักเรียน (Light)](./assets/08-students-light.png) | ![ห้องเรียนและนักเรียน (Dark)](./assets/08-students-dark.png) |
| 9 | คณะครู & ลิงก์แชร์ Wi-Fi | `/teachers` | ![คณะครูและลิงก์แชร์ (Light)](./assets/09-teachers-light.png) | ![คณะครูและลิงก์แชร์ (Dark)](./assets/09-teachers-dark.png) |

---

## 3. การเปรียบเทียบโครงสร้างหน้าจอ (Surface & Shared Owner Mapping)

| หน้าจอเป้าหมาย (Target) | พื้นผิวเทียบเคียงในระบบ (Peer Surface) | คอมโพเนนต์/สโตร์ที่ใช้ร่วมกัน (Shared Owner) | ความแตกต่างที่สมเหตุสมผล |
| --- | --- | --- | --- |
| `LoginView.vue` (ล็อกอิน & สมัครครูใหม่) | การ์ดฟอร์ม Modal ในระบบ | `stores/auth.js`, `api/http.js` | แยก Layout แบบเต็มจอ (`meta.guest`) ไม่มี Sidebar และตัวเลือกห้องเรียน |
| `DashboardView.vue` (ภาพรวมวันนี้) | `AttendanceView.vue` | `stores/classroom.js`, `stores/auth.js` | แสดงข้อมูลรวมทุกห้องพร้อมกัน ไม่กรองตาม Dropdown ห้องเรียนด้านบน |
| `AttendanceView.vue` (เช็คชื่อ & สถิติ) | `GradesView.vue`, `EvaluationView.vue` | `App.vue` Global Classroom Selector, `xlsx` | ใช้ปุ่มกดสถานะ 5 สีแบบ One-Tap แทนช่องกรอกตัวเลข/Dropdown |
| `GradesView.vue` (ตารางคะแนน & ตัดเกรด) | `EvaluationView.vue` | `stores/classroom.js`, `xlsx` | คำนวณคะแนนรวมและตัดเกรด `0–4` ทันทีฝั่ง Client ขณะพิมพ์ (`computedStudents`) |
| `TeachersView.vue` (คณะครู & อนุมัติสิทธิ์) | `StudentsView.vue` | `stores/auth.js` (`isAdmin`, `pendingTeacherCount`) | ซ่อนคอลัมน์จัดการและกล่องอนุมัติเมื่อผู้ใช้ไม่ใช่ `admin` |

---

## 4. ตารางผลการรีวิวครบ 6 มุมมอง (Six-Lens Coverage Table)

| มุมมอง (Lens) | สถานะ | พื้นผิวที่เปรียบเทียบ | สรุปผลการตรวจสอบ |
| --- | --- | --- | --- |
| **1. Entry** | `mismatch` | `LoginView.vue` เทียบกับ Modal ทั้ง 6 จุดใน `StudentsView`, `GradesView`, `TeachersView` | การเปลี่ยนหน้าและคงค่า `username` หลังสมัครทำงานถูกต้อง แต่หน้าต่าง Modal ทั้งหมดปิดได้เฉพาะปุ่ม "ยกเลิก" ยังไม่รองรับการกดปุ่ม `Escape` หรือคลิกพื้นหลังเพื่อปิด |
| **2. Loading** | `mismatch` | `AttendanceView`, `GradesView`, `EvaluationView`, `StudentsView` | ปุ่มบันทึกป้องกันการกดซ้ำ (`:disabled="saving"`) ครบถ้วน แต่เวลาสลับห้องเรียน ตารางทั้งหมดถูกซ่อนแทนที่ด้วยข้อความ `"กำลังโหลด..."` ทำให้เกิด Layout Shift แนวตั้ง |
| **3. Empty** | `mismatch` | `GradesView` / `StudentsView` เทียบกับ `EvaluationView` / `AttendanceView` (แท็บสถิติ) | `GradesView` และ `StudentsView` มี Empty State พร้อมปุ่ม CTA ชัดเจน แต่แท็บสถิติเวลาเรียนและหน้าประเมินคุณลักษณะแสดงเฉพาะหัวตารางเปล่าเมื่อห้องเรียนยังไม่มีนักเรียน |
| **4. Actions** | `mismatch` | `GradesView.vue` เทียบกับ `AttendanceView.vue` | ลำดับความสำคัญของปุ่มชัดเจน แต่ใน `GradesView` เกรดคำนวณเปลี่ยนทันทีที่พิมพ์ตัวเลขโดยยังไม่มีป้ายเตือน `"ยังไม่ได้บันทึก"` หากครูเผลอเปลี่ยนหน้าก่อนกดบันทึกคะแนน |
| **5. Titled scrolling** | `mismatch` | `App.vue` (Mobile Nav) และตารางกว้างใน `GradesView` / `EvaluationView` | Header ด้านบนตรึงตำแหน่ง (`sticky top-0`) ดีแล้ว แต่เมนูด้านล่างบนมือถือมี 6 ปุ่มทำให้ค่อนข้างแน่นบนจอแคบ และคอลัมน์ "ชื่อ-นามสกุล" ในตารางกว้างยังไม่ได้ตรึง `sticky left-0` เวลาเลื่อนแนวนอน |
| **6. Icons and color** | `mismatch` | Modal Overlays ใน `StudentsView`, `GradesView`, `TeachersView` | สีสถานะ (`emerald`, `amber`, `sky`, `purple`, `rose`) สื่อความหมายสอดคล้องกันทั้งระบบ แต่คลาส `backdrop-blur-xs` ใน Modal เป็นคลาสของ Tailwind v4 (โปรเจกต์ใช้ Tailwind v3.4.16 จึงควรเป็น `backdrop-blur-sm`) และระบบยังไม่มี Dark Mode |

---

## 5. รายละเอียดประเด็นที่พบและแนวทางแก้ไข (Actionable UX/UI Findings)

1. **[F-01] หน้าต่าง Modal ไม่รองรับปุ่ม `Escape` และการคลิกฉากหลัง (Lens: Entry & Icons/Color)**
   - **จุดที่พบ:** `frontend/src/views/StudentsView.vue`, `GradesView.vue`, `TeachersView.vue`
   - **สาเหตุ:** Div ฉากหลังของ Modal ไม่มี `@click.self` และไม่มี Listener สำหรับปุ่ม `Escape` รวมถึงใช้คลาส `backdrop-blur-xs` ซึ่งไม่มีใน Tailwind v3.4
   - **ข้อเสนอแก้ไข:** สร้างคอมโพเนนต์กลาง `BaseModal.vue` ที่รองรับ `Escape`, `@click.self` และใช้ `backdrop-blur-sm`

2. **[F-02] ไม่มีป้ายแจ้งเตือนเมื่อแก้ไขคะแนน/การประเมินค้างไว้แล้วยังไม่กดบันทึก (Lens: Actions)**
   - **จุดที่พบ:** `frontend/src/views/GradesView.vue` และ `EvaluationView.vue`
   - **สาเหตุ:** การคำนวณเกรดแบบเรียลไทม์ (`liveTotal`, `liveGrade`) อัปเดตบนหน้าจอทันทีจนอาจทำให้คุณครูเข้าใจว่าบันทึกอัตโนมัติแล้ว
   - **ข้อเสนอแก้ไข:** เพิ่มตัวแปร `isDirty` เมื่อมีการแก้ค่าในตาราง เพื่อแสดงป้ายเตือนสีส้ม `"มีการแก้ไขที่ยังไม่ได้กดบันทึก"` และแจ้งเตือน `beforeRouteLeave` ก่อนเปลี่ยนหน้า

3. **[F-03] คอลัมน์ชื่อนักเรียนเลื่อนตกขอบซ้ายเมื่อตารางมีหลายช่องคะแนนหรือเปิดโหมดคุณลักษณะ 8 ข้อ (Lens: Titled scrolling)**
   - **จุดที่พบ:** `frontend/src/views/GradesView.vue` และ `EvaluationView.vue` (โหมดละเอียด 8 ข้อ)
   - **ข้อเสนอแก้ไข:** เพิ่ม `sticky left-0 bg-white z-10` ให้คอลัมน์เลขที่/ชื่อ-นามสกุล เพื่อให้คุณครูมองเห็นชื่อนักเรียนเสมอขณะกรอกช่องคะแนนท้ายตาราง

4. **[F-04] แถบเมนูด้านล่างบนมือถือ (`Bottom Tab Bar`) แสดง 6 เมนูเรียงกันแน่นเกินไปบนจอแคบ (Lens: Titled scrolling)**
   - **จุดที่พบ:** `frontend/src/App.vue` (`navItems` 6 รายการในแถบ `md:hidden fixed bottom-0`)
   - **ข้อเสนอแก้ไข:** แสดง 4–5 เมนูหลักที่ใช้ในคาบเรียนบ่อยที่สุดในแถบล่าง (ภาพรวม, เช็คชื่อ, คะแนน, คุณลักษณะ) และย้ายเมนูตั้งค่า (ห้องเรียน & คณะครู) ไปไว้ที่เมนูมุมขวาบนในหน้าจอมือถือ

5. **[F-05] ขาดข้อความ Empty State ในตารางประเมินคุณลักษณะและแท็บสถิติเวลาเรียนเมื่อห้องเรียนใหม่ยังไม่มีนักเรียน (Lens: Empty)**
   - **จุดที่พบ:** `frontend/src/views/EvaluationView.vue` และ `AttendanceView.vue` (แท็บ `stats`)
   - **ข้อเสนอแก้ไข:** เพิ่มแถวข้อความแนะนำพร้อมปุ่มลัดไปยังหน้า `/students` เหมือนใน `GradesView.vue`
