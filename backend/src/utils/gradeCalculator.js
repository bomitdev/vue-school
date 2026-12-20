/**
 * คำนวณเกรด 8 ระดับตามเกณฑ์มาตรฐานกระทรวงศึกษาธิการ (0, 1, 1.5, 2, 2.5, 3, 3.5, 4)
 * @param {number} totalScore คะแนนรวมที่ได้
 * @param {number} totalMaxScore คะแนนเต็มรวมของทุกช่อง
 */
function calculateThaiGrade(totalScore, totalMaxScore) {
  if (!totalMaxScore || totalMaxScore <= 0) {
    return { percentage: 0, grade: '-' };
  }
  const percentage = Math.round(((totalScore / totalMaxScore) * 100) * 100) / 100;
  // ปัดเศษทศนิยมตามหลักปฏิบัติ ปพ.5 (เช่น 79.5 -> 80)
  const rounded = Math.round(percentage);

  let grade = 0;
  if (rounded >= 80) grade = 4;
  else if (rounded >= 75) grade = 3.5;
  else if (rounded >= 70) grade = 3;
  else if (rounded >= 65) grade = 2.5;
  else if (rounded >= 60) grade = 2;
  else if (rounded >= 55) grade = 1.5;
  else if (rounded >= 50) grade = 1;
  else grade = 0;

  return { percentage, grade };
}

/**
 * สรุปผลคุณลักษณะอันพึงประสงค์รวมจาก 8 ข้อ (0 - 3)
 * หากมีข้อใดได้ 0 ผลรวมจะเป็น 0 (ไม่ผ่าน) มิฉะนั้นใช้ค่าเฉลี่ยปัดเศษตามเกณฑ์
 */
function calculateDesirableOverall(traits) {
  const nums = traits.map((v) => Number(v ?? 3));
  if (nums.some((v) => v === 0)) return 0;
  const avg = nums.reduce((sum, v) => sum + v, 0) / nums.length;
  return Math.round(avg);
}

module.exports = {
  calculateThaiGrade,
  calculateDesirableOverall
};
