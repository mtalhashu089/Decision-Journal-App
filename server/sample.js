// Realistic sample decisions of a student / young professional. Dates are relative to "today"
// so the demo always shows a mix of Completed, Due, Overdue and Not Yet Due decisions.
const { addDays, addMonths } = require('./logic');

// [title, category, daysAgo, option, reasons, expected, confidence, risk, mood, assumptions, review? [daysAfter, actual, match, lessons, processRating, assumptionsCorrect]]
const S = [
  ['Pick AI elective over Networking', 'Education', 320, 'Take the AI elective', 'Jobs I want mention machine learning and I enjoyed the intro lectures.', 'Finish with an A- and build one portfolio project.', 4, 2, 'calm', 'The course will be project-based.', [185, 'Got a B+ and finished one small project.', 'matched', 'Interest alone carried me. I should check the grading style before enrolling.', 4, 'yes']],
  ['Do a summer course instead of an internship', 'Education', 300, 'Enroll in the summer course', 'I wanted to clear a backlog fast and felt behind my friends.', 'Clear the backlog and still learn a new skill.', 5, 3, 'stressed', 'The course schedule leaves free time.', [186, 'Cleared the backlog but burned out and learned nothing new.', 'not_matched', 'I decided while anxious and never checked the real workload.', 2, 'no']],
  ['Join a weekly study group', 'Education', 290, 'Join the Sunday group', 'Explaining topics to others helps me remember them.', 'Better quiz scores within two months.', 3, 1, 'calm', 'The group stays small and focused.', [184, 'Quiz scores improved and I made two good friends.', 'matched', 'Low-risk habits often pay off. Worth repeating.', 3, 'yes']],
  ['Accept internship at a small startup', 'Career', 280, 'Accept the startup offer', 'More responsibility than a large company and a chance to learn many skills.', 'Real project experience and a strong recommendation letter.', 5, 3, 'excited', 'The startup will stay funded for six months.', [183, 'Gained skills, but funding ran short and the internship ended early.', 'partial', 'I was sure about the company and never asked about funding.', 4, 'partly']],
  ['Decline a higher-paying job far away', 'Career', 270, 'Stay and finish my degree', 'Finishing on time matters more than a short-term salary.', 'Graduate on schedule and get similar offers later.', 4, 2, 'calm', 'Similar offers will appear after graduation.', [190, 'Graduated on time and received two offers.', 'matched', 'Writing down what I was giving up made the choice easier.', 5, 'yes']],
  ['Start night-shift freelancing', 'Career', 260, 'Freelance nights, study days', 'Extra income would cover my fees and clients are active at night.', 'Earn enough to pay next semester fees.', 5, 4, 'rushed', 'I can sleep well during the day.', [185, 'Earned less than half and my grades dropped.', 'not_matched', 'I rushed and ignored sleep as a cost.', 2, 'no']],
  ['Buy a laptop on installments', 'Finance', 250, 'Buy the mid-range laptop on 12 installments', 'My old laptop kept crashing before deadlines.', 'Stable setup and no missed deadlines.', 5, 4, 'pressured', 'Monthly payments fit within my allowance.', [180, 'Laptop works well, but installments strained my budget.', 'not_matched', 'I was pressured by a deadline and skipped comparing options.', 2, 'no']],
  ['Put savings into a fixed deposit', 'Finance', 240, 'Lock Rs. 50,000 for six months', 'I do not need the money soon and wanted a steady return.', 'Earn a small, predictable profit.', 3, 1, 'calm', 'I will not need emergency cash.', [183, 'Received the expected profit.', 'matched', 'Boring and safe works. Keep an emergency fund separate.', 4, 'yes']],
  ['Lend money to a friend', 'Finance', 235, 'Lend Rs. 15,000', 'He promised to repay in two months and I trusted him.', 'Repaid within two months.', 4, 3, 'pressured', 'He has a stable income.', [182, 'Only half was returned after five months.', 'not_matched', 'I was uncomfortable saying no. Decide the amount I can afford to lose.', 3, 'no']],
  ['Start selling stickers online', 'Business', 230, 'Launch a small sticker shop', 'Low startup cost and I enjoy designing.', 'Ten orders per month within three months.', 4, 2, 'excited', 'Social media will bring customers.', [181, 'About four orders per month and printing costs were higher than planned.', 'partial', 'I tested demand too late. Next time sell a sample batch first.', 4, 'partly']],
  ['Move to a quieter hostel room', 'Personal', 225, 'Move to the third-floor room', 'Noise at night hurts my sleep and focus.', 'Sleep better and study more.', 2, 1, 'tired', 'The new room is also quiet in exams season.', [180, 'Sleep improved noticeably.', 'matched', 'Even with low confidence, fixing a clear problem worked.', 4, 'yes']],
  ['Wake up at 5 am daily', 'Personal', 215, 'Try a 5 am routine', 'Mornings are quiet and I want extra study time.', 'Study two extra hours each day.', 3, 1, 'calm', 'I can sleep by 10 pm.', [182, 'Kept it for a month, then slipped. About one extra hour on good weeks.', 'partial', 'A smaller change, like 6 am, may have lasted.', 3, 'partly']],
  ['Choose a final-year project topic', 'Education', 200, 'Build a study-planner web app', 'It combines skills I want to practise and has a clear user.', 'A working prototype by the mid-term demo.', 4, 2, 'excited', 'My team will share the work equally.'],
  ['Apply for a study-abroad scholarship', 'Career', 184, 'Apply this cycle', 'Deadlines come once a year and applying is cheap.', 'Reach the interview round.', 3, 2, 'calm', 'My documents are ready in time.'],
  ['Partner with a classmate on freelance work', 'Business', 120, 'Split work 50/50', 'Our skills complement each other.', 'Complete three paid projects in six months.', 4, 3, 'excited', 'We will meet deadlines together.'],
  ['Limit social media to one hour a day', 'Personal', 40, 'Use app timers', 'I lose hours scrolling before exams.', 'Gain about 10 hours a week.', 3, 1, 'tired', 'I will not bypass the timer.', null, addMonths],
  ['Save 10% of my allowance every month', 'Finance', 10, 'Automatic monthly transfer', 'I have no safety cushion at the moment.', 'An emergency fund of Rs. 20,000 in a year.', 4, 1, 'calm', 'My income stays similar.'],
  ['Learn React before Node.js', 'Career', 'due', 'Start with React', 'Most internship ads list React first.', 'Build and deploy a small project in two months.', 3, 2, 'calm', 'I can finish a course in four weeks.'],
];

function insertSamples(db, userId, today) {
  const ins = db.prepare(`INSERT INTO decisions (user_id, title, description, category, decision_date, selected_option, reasons, expected_outcome, alternatives,
    assumptions, confidence, risk, mood, review_date, is_sample) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)`);
  const rev = db.prepare(`INSERT INTO reviews (decision_id, review_date, actual_outcome, match, lessons, assumptions_correct, process_rating) VALUES (?,?,?,?,?,?,?)`);
  db.transaction(() => {
    for (const s of S) {
      const [title, cat, ago, option, reasons, expected, conf, risk, mood, assumptions, review] = s;
      const date = ago === 'due' ? addMonths(today, -6) : addDays(today, -ago);
      const reviewDate = s[11] === addMonths ? addMonths(date, 3) : addMonths(date, 6);
      const id = ins.run(userId, title, `I needed to decide: ${title.toLowerCase()}.`, cat, date, option, reasons, expected,
        'Do nothing / keep the current plan.', assumptions, conf, risk, mood, reviewDate).lastInsertRowid;
      if (Array.isArray(review)) rev.run(id, addDays(date, review[0]), review[1], review[2], review[3], review[5], review[4]);
    }
  })();
  return S.length;
}
module.exports = { insertSamples };
