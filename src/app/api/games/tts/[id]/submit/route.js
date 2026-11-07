import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ttsCrossword, ttsQuestion, ttsSubmission, task, taskSubmission, memberProfile, xpTransaction, user } from "@/db/schema";
import { eq, and, desc } from "drizzle-orm";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { calculateSpeedBonusXp } from "@/lib/xpUtils";

function formatSeconds(sec) {
  if (!sec && sec !== 0) return "00:00";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export async function POST(req, { params }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Harap login terlebih dahulu" }, { status: 401 });
    }

    const resolvedParams = await params;
    const crosswordId = parseInt(resolvedParams.id);
    if (isNaN(crosswordId)) {
      return NextResponse.json({ error: "ID TTS tidak valid" }, { status: 400 });
    }

    const body = await req.json();
    const {
      userAnswers = {}, // { [questionId]: "ANSWER" }
      wordStatuses = {},
      wordAttempts = {},
      attemptHistory = {},
      mistakeCount = 0,
      elapsedTime = 0,
      taskId = null,
    } = body;

    const parsedMistakes = Math.max(0, parseInt(mistakeCount) || 0);
    const memberId = parseInt(session.user.id);

    // 1. Fetch crossword & questions
    const crossword = await db.query.ttsCrossword.findFirst({
      where: eq(ttsCrossword.id, crosswordId),
      with: {
        questions: true,
      },
    });

    if (!crossword) {
      return NextResponse.json({ error: "TTS tidak ditemukan" }, { status: 404 });
    }

    const questions = crossword.questions || [];
    if (questions.length === 0) {
      return NextResponse.json({ error: "TTS ini belum memiliki pertanyaan" }, { status: 400 });
    }

    // 2. Evaluate answers and collect trial attempt history
    let correctCount = 0;
    let wrongCount = 0;
    const detailedAnswers = [];
    const usedHistoryKeys = new Set();

    questions.forEach((q) => {
      const cleanExpected = String(q.answer || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
      const rawUserAns = userAnswers[q.id] || userAnswers[String(q.id)] || userAnswers[q.clue] || "";
      const cleanUserAns = String(rawUserAns).toUpperCase().replace(/[^A-Z0-9]/g, "");

      // 2a. Match attempt history for this question
      let historyList = [];
      let attemptsCount = 0;

      // Check if attemptHistory directly has key by q.id
      if (attemptHistory[q.id] && Array.isArray(attemptHistory[q.id])) {
        historyList = attemptHistory[q.id];
        attemptsCount = wordAttempts[q.id] || historyList.length;
        usedHistoryKeys.add(String(q.id));
      } else if (attemptHistory[String(q.id)] && Array.isArray(attemptHistory[String(q.id)])) {
        historyList = attemptHistory[String(q.id)];
        attemptsCount = wordAttempts[String(q.id)] || historyList.length;
        usedHistoryKeys.add(String(q.id));
      } else {
        // Find by word key ("ACROSS-1", "DOWN-2", etc.)
        for (const [key, hist] of Object.entries(attemptHistory)) {
          if (!usedHistoryKeys.has(key) && Array.isArray(hist) && hist.length > 0) {
            // If any answer matches or if last answer is correct or if status matches
            const lastHist = String(hist[hist.length - 1] || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
            const hasExactExpected = hist.some((h) => String(h).toUpperCase().replace(/[^A-Z0-9]/g, "") === cleanExpected);
            if (hasExactExpected || lastHist === cleanExpected || wordStatuses[key] === "CORRECT") {
              historyList = hist;
              attemptsCount = wordAttempts[key] || hist.length;
              usedHistoryKeys.add(key);
              break;
            }
          }
        }

        // Fallback: match any unused key with same length or remaining
        if (historyList.length === 0) {
          for (const [key, hist] of Object.entries(attemptHistory)) {
            if (!usedHistoryKeys.has(key) && Array.isArray(hist) && hist.length > 0) {
              const histSample = String(hist[0] || "").replace(/[^A-Z0-9]/g, "");
              if (histSample.length === cleanExpected.length || cleanUserAns === "REVEALED_AFTER_WRONG") {
                historyList = hist;
                attemptsCount = wordAttempts[key] || hist.length;
                usedHistoryKeys.add(key);
                break;
              }
            }
          }
        }
      }

      const lastAttemptTyped = historyList.length > 0 ? String(historyList[historyList.length - 1]).toUpperCase().replace(/[^A-Z0-9]/g, "") : "";

      const isCorrect =
        cleanUserAns !== "REVEALED_AFTER_WRONG" &&
        cleanUserAns !== "KUNCI_DIBUKA_KARENA_SALAH" &&
        cleanExpected.length > 0 &&
        (cleanExpected === cleanUserAns || cleanExpected === lastAttemptTyped);

      if (isCorrect) {
        correctCount += 1;
      } else {
        wrongCount += 1;
      }

      // Display string for user answer
      let displayUserAns = "-";
      if (isCorrect) {
        displayUserAns = cleanExpected;
      } else if (cleanUserAns === "REVEALED_AFTER_WRONG" || cleanUserAns === "KUNCI_DIBUKA_KARENA_SALAH" || !cleanUserAns) {
        displayUserAns = lastAttemptTyped ? `${lastAttemptTyped} (Kunci Dibuka)` : "[Kunci Dibuka Otomatis]";
      } else {
        displayUserAns = cleanUserAns;
      }

      const finalAttemptsCount = isCorrect
        ? Math.max(attemptsCount, historyList.length, 1)
        : Math.max(attemptsCount, historyList.length, 2);

      detailedAnswers.push({
        questionId: q.id,
        clue: q.clue,
        userAnswer: displayUserAns,
        correctAnswer: cleanExpected,
        isCorrect,
        status: isCorrect
          ? (finalAttemptsCount > 1 ? "CORRECT_AFTER_ATTEMPTS" : "CORRECT")
          : "REVEALED_AFTER_WRONG",
        attemptsCount: finalAttemptsCount,
        attemptHistory: historyList,
      });
    });

    const totalQuestions = questions.length;
    const totalWrongAttempts = Math.max(wrongCount, parsedMistakes);
    // Score based on correct answers out of total questions
    const score = totalQuestions > 0 ? Math.max(0, Math.round((correctCount / totalQuestions) * 100)) : 0;

    // 3. Find linked task (if any)
    let linkedTask = null;
    if (taskId) {
      linkedTask = await db.query.task.findFirst({
        where: eq(task.id, parseInt(taskId)),
      });
    }

    if (!linkedTask) {
      linkedTask = await db.query.task.findFirst({
        where: eq(task.ttsCrosswordId, crosswordId),
        orderBy: [desc(task.createdAt)],
      });
    }

    let xpEarned = 0;
    let submissionRecord = null;

    if (linkedTask) {
      // 3a. Validasi Tenggat Waktu jika pengumpulan terlambat tidak diizinkan
      if (linkedTask.allowLateSubmission === false && linkedTask.deadline && new Date() > new Date(linkedTask.deadline)) {
        return NextResponse.json(
          { error: "Tenggat waktu pengumpulan tugas ini telah berakhir. Submisi sudah ditutup." },
          { status: 400 }
        );
      }

      // 3b. Validasi Prasyarat Main Quest jika linkedTask adalah Side Quest terkunci
      if (linkedTask.prerequisiteTaskId) {
        const prereqSub = await db.query.taskSubmission.findFirst({
          where: and(
            eq(taskSubmission.taskId, linkedTask.prerequisiteTaskId),
            eq(taskSubmission.memberId, memberId),
            eq(taskSubmission.status, "APPROVED")
          ),
        });

        if (!prereqSub) {
          return NextResponse.json(
            { error: "Side Quest ini masih terkunci. Selesaikan Main Quest prasyarat terlebih dahulu." },
            { status: 403 }
          );
        }
      }

      // 4. Calculate XP based on Admin's configured ttsScoringMode
      const scoringMode = linkedTask.ttsScoringMode || "COMPLETION";
      const maxRewardXp = linkedTask.rewardXp || 0;
      let baseXp = 0;

      if (scoringMode === "COMPLETION") {
        // Full XP upon completion regardless of mistakes (Flat XP)
        baseXp = maxRewardXp;
      } else if (scoringMode === "PROPORTIONAL") {
        // Proportional XP based on ratio of correct answers, rounded up (Math.ceil)
        baseXp = totalQuestions > 0 ? Math.ceil((correctCount / totalQuestions) * maxRewardXp) : 0;
      } else if (scoringMode === "PERFECT") {
        // Perfect score only (100% correct, 0 mistakes)
        baseXp = (correctCount === totalQuestions && totalWrongAttempts === 0) ? maxRewardXp : 0;
      }

      // Hitung Bonus Kecepatan (Speed Bonus) jika diaktifkan di task
      const isSpeedBonusEnabled = linkedTask.enableSpeedBonus !== false;
      let speedBonusXp = 0;
      if (isSpeedBonusEnabled && baseXp > 0) {
        speedBonusXp = calculateSpeedBonusXp(
          linkedTask.createdAt,
          linkedTask.deadline,
          new Date()
        );
      }

      xpEarned = baseXp + speedBonusXp;

      let feedback = `Skor: ${score}% | Terpecahkan: ${correctCount}/${totalQuestions} | Kesalahan Input: ${totalWrongAttempts}x | Waktu: ${formatSeconds(elapsedTime)} | XP Dasar: +${baseXp} XP`;
      if (speedBonusXp > 0) {
        feedback += ` | Bonus Kecepatan: +${speedBonusXp} XP`;
      }
      if (speedBonusXp > 0) {
        feedback += ` (Total: +${xpEarned} XP)`;
      }

      const fileUrl = `[TTS Game] Skor: ${score}% (${correctCount}/${totalQuestions} Terpecahkan, ${totalWrongAttempts}x Keliru)`;

      // 5. Cek apakah sudah pernah mengerjakan (hanya 1x pengerjaan)
      const existingSubmission = await db.query.taskSubmission.findFirst({
        where: and(
          eq(taskSubmission.taskId, linkedTask.id),
          eq(taskSubmission.memberId, memberId)
        ),
      });

      if (existingSubmission) {
        return NextResponse.json(
          { error: "Penugasan TTS ini sudah pernah dikerjakan. Tugas hanya dapat diselesaikan 1 kali." },
          { status: 400 }
        );
      }

      const [insertedSub] = await db
        .insert(taskSubmission)
        .values({
          taskId: linkedTask.id,
          memberId: memberId,
          status: "APPROVED",
          score: score,
          correctCount: correctCount,
          wrongCount: wrongCount,
          totalQuestions: totalQuestions,
          xpEarned: xpEarned,
          timeTakenSeconds: elapsedTime,
          feedback: feedback,
          fileUrl: fileUrl,
          answers: detailedAnswers,
          submittedAt: new Date(),
        })
        .returning();

      submissionRecord = insertedSub;

      // 6. Tambahkan XP ke Member Profile jika ada perolehan XP
      if (xpEarned > 0) {
        const profile = await db.query.memberProfile.findFirst({
          where: eq(memberProfile.userId, memberId),
        });

        if (!profile) {
          await db.insert(memberProfile).values({
            userId: memberId,
            xp: xpEarned,
            level: Math.floor(xpEarned / 100) + 1,
          });
        } else {
          const nextXp = profile.xp + xpEarned;
          const nextLevel = Math.floor(nextXp / 100) + 1;
          await db
            .update(memberProfile)
            .set({ xp: nextXp, level: nextLevel })
            .where(eq(memberProfile.userId, memberId));
        }

        const reasons = [
          `Penyelesaian TTS: ${crossword.title} (${correctCount}/${totalQuestions} Terpecahkan, Skor ${score}%) +${baseXp} XP`
        ];
        if (speedBonusXp > 0) {
          reasons.push(`Bonus Kecepatan: +${speedBonusXp} XP`);
        }

        await db.insert(xpTransaction).values({
          userId: memberId,
          amount: xpEarned,
          reason: reasons.join(" | "),
          sourceType: "task",
          sourceId: submissionRecord.id,
        });
      }

      // 7. Realtime sync to Google Spreadsheet if connected
      if (linkedTask.spreadsheetId) {
        try {
          const userRecord = await db.query.user.findFirst({
            where: eq(user.id, memberId),
            with: {
              department: true,
              division: true,
            },
          });

          const { appendOrUpdateTaskSubmissionToSheet } = await import("@/lib/googleSheets");
          appendOrUpdateTaskSubmissionToSheet(linkedTask.spreadsheetId, {
            id: submissionRecord.id,
            memberId: submissionRecord.memberId,
            memberName: userRecord?.name || session.user.name,
            memberEmail: userRecord?.email || session.user.email,
            departmentName: userRecord?.department?.name || "-",
            divisionName: userRecord?.division?.name || "-",
            status: submissionRecord.status,
            fileUrl: submissionRecord.fileUrl,
            feedback: submissionRecord.feedback,
            submittedAt: submissionRecord.submittedAt,
            taskDeadline: linkedTask.deadline,
          }).catch((sheetErr) => {
            console.warn("[TTS Submit] Background Google Sheet sync error:", sheetErr.message);
          });
        } catch (sheetSyncErr) {
          console.warn("[TTS Submit] Google Sheet sync exception:", sheetSyncErr.message);
        }
      }
    } else {
      // Standalone TTS game (without linked task)
      // Check whether user has already completed this standalone crossword to prevent infinite XP farming
      const existingTtsSubmission = await db.query.ttsSubmission.findFirst({
        where: and(
          eq(ttsSubmission.crosswordId, crossword.id),
          eq(ttsSubmission.memberId, memberId)
        ),
      });

      if (existingTtsSubmission) {
        // Already completed previously; zero out XP earned to ensure strictly idempotent scoring
        xpEarned = 0;
      } else {
        const configuredXp = crossword.rewardXp !== undefined && crossword.rewardXp !== null ? crossword.rewardXp : 0;
        xpEarned = configuredXp;
        if (score < 50 && xpEarned > 0) {
          xpEarned = Math.round(xpEarned * (score / 100));
        }

        if (xpEarned > 0) {
          const profile = await db.query.memberProfile.findFirst({
            where: eq(memberProfile.userId, memberId),
          });

          if (!profile) {
            await db.insert(memberProfile).values({
              userId: memberId,
              xp: xpEarned,
              level: Math.floor(xpEarned / 100) + 1,
            });
          } else {
            const nextXp = profile.xp + xpEarned;
            const nextLevel = Math.floor(nextXp / 100) + 1;
            await db
              .update(memberProfile)
              .set({ xp: nextXp, level: nextLevel })
              .where(eq(memberProfile.userId, memberId));
          }

          await db.insert(xpTransaction).values({
            userId: memberId,
            amount: xpEarned,
            reason: `Penyelesaian Game TTS: ${crossword.title} (${correctCount}/${totalQuestions} Benar)`,
            sourceType: "tts",
            sourceId: crossword.id,
          });
        }
      }
    }

    // 8. Record to ttsSubmission table for centralized forensic logs & mentoring tracking
    let ttsSubmissionRecord = null;
    try {
      const [newTtsSub] = await db
        .insert(ttsSubmission)
        .values({
          crosswordId: crossword.id,
          memberId: memberId,
          taskId: linkedTask?.id || null,
          taskSubmissionId: submissionRecord?.id || null,
          score: score,
          correctCount: correctCount,
          wrongCount: wrongCount,
          mistakeAttempts: totalWrongAttempts,
          totalQuestions: totalQuestions,
          xpEarned: xpEarned,
          timeTakenSeconds: elapsedTime,
          answers: detailedAnswers,
          status: "COMPLETED",
          submittedAt: new Date(),
        })
        .returning();
      ttsSubmissionRecord = newTtsSub;
    } catch (dbErr) {
      console.error("[TTS Submit] Error recording ttsSubmission:", dbErr);
    }

    return NextResponse.json({
      success: true,
      score,
      correctCount,
      wrongCount,
      mistakeAttempts: totalWrongAttempts,
      totalQuestions,
      xpEarned,
      baseXp: typeof baseXp !== 'undefined' ? baseXp : xpEarned,
      speedBonusXp: typeof speedBonusXp !== 'undefined' ? speedBonusXp : 0,
      elapsedTime,
      taskId: linkedTask?.id || null,
      taskTitle: linkedTask?.title || null,
      submissionId: submissionRecord?.id || null,
      ttsSubmissionId: ttsSubmissionRecord?.id || null,
      detailedAnswers,
      message: "Jawaban TTS berhasil dinilai dan dicatat ke sistem!",
    });
  } catch (error) {
    console.error("Error submitting TTS answers:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
