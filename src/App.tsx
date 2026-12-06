import React, { useState, useEffect } from 'react';
import { Header } from './components/Header';
import { Sidebar, resolveUserDisplayName } from './components/Sidebar';
import { FloatingAssistant } from './components/FloatingAssistant';
import { StudentAssistantChat } from './components/StudentAssistantChat';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PortalView } from './components/PortalView';

import { DashboardModule } from './components/modules/DashboardModule';
import { Lesson5EModule } from './components/modules/Lesson5EModule';
import { ExamManagementModule } from './components/modules/ExamManagementModule';
import { AssignmentModule } from './components/modules/AssignmentModule';
import { QuestionBankModule } from './components/modules/QuestionBankModule';
import { InteractiveGamesModule } from './components/modules/InteractiveGamesModule';
import { UserManagementModule } from './components/modules/UserManagementModule';
import { HocBaSoModule } from './components/modules/HocBaSoModule';
import { StudentAssignmentModule } from './components/modules/StudentAssignmentModule';
import { StudentExamModule } from './components/modules/StudentExamModule';
import { StudentLessonModule } from './components/modules/StudentLessonModule';
import { StudentELearning } from './components/modules/StudentELearning';
import { PublicLessonPlayerView } from './components/modules/PublicLessonPlayerView';
import { PublicGamePlayerView } from './components/modules/PublicGamePlayerView';
import { UseQuestionBankModal } from './components/modules/UseQuestionBankModal';
import { GameRoomConfigModal } from './components/modules/GameRoomConfigModal';
import { DigitalResourcePortal } from './components/portal/DigitalResourcePortal';

import { ModuleType, UserRole, Lesson5EPlan, ExamPaper, HomeworkAssignment, QuestionItem, GameItem, UserAccount, ActivityLog, StudentRecord } from './types';
import {
  INITIAL_DASHBOARD_STATS,
  INITIAL_LESSONS,
  INITIAL_EXAMS,
  INITIAL_ASSIGNMENTS,
  INITIAL_QUESTIONS,
  INITIAL_GAMES,
  INITIAL_USERS,
  INITIAL_ACTIVITY_LOGS
} from './services/mockData';
import { db, auth } from './services/firebase';
import { collection, doc, setDoc, deleteDoc, onSnapshot } from 'firebase/firestore';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { resolveTeacherNameByEmail } from './services/teacherStorageService';
import {
  saveQuestionToFirestore,
  saveQuestionsBatchToFirestore,
  deleteQuestionFromFirestore,
  deleteQuestionsBatchFromFirestore,
  subscribeToQuestionsFromFirestore,
  getLocalCachedQuestions
} from './services/questionStorageService';
import {
  saveExamToFirestore,
  deleteExamFromFirestore,
  subscribeToExamsFromFirestore,
  getLocalCachedExams
} from './services/examStorageService';
import {
  saveAssignmentToFirestore,
  deleteAssignmentFromFirestore,
  subscribeToAssignmentsFromFirestore,
  getLocalCachedAssignments
} from './services/assignmentStorageService';
import {
  saveGameToFirestore,
  deleteGameFromFirestore,
  subscribeToGamesFromFirestore,
  getLocalCachedGames,
  extractGameIdFromPath
} from './services/gameStorageService';
import { initializeAndSyncAllCollections } from './services/dbInitService';
import {
  saveLessonToFirestore,
  deleteLessonFromFirestore,
  subscribeToLessonsFromFirestore,
  getLocalCachedLessons,
  extractLessonIdFromPath
} from './services/lessonStorageService';
import { CheckCircle2, AlertCircle, Info, Sparkles, X } from 'lucide-react';
import { RewardToastNotification } from './components/common/RewardToastNotification';
import {
  checkInitialSsoAutoLogin,
  cleanSsoParamsFromUrl,
  clearSsoSession,
  decodeUtf8Base64,
  persistSsoTeacherSession,
} from './services/ssoAutoLoginService';

export function App() {
  const initialSso = React.useMemo(() => checkInitialSsoAutoLogin(), []);
  const [publicLessonId, setPublicLessonId] = useState<string | null>(() => extractLessonIdFromPath());
  const [publicGameId, setPublicGameId] = useState<string | null>(() => extractGameIdFromPath());
  const [showPortal, setShowPortal] = useState<boolean>(
    () => !extractLessonIdFromPath() && !extractGameIdFromPath() && !initialSso?.authenticated && !(typeof window !== 'undefined' && localStorage.getItem('eduplay_student_session'))
  );
  const [activeModule, setActiveModule] = useState<ModuleType>(
    () => initialSso?.targetModule || (typeof window !== 'undefined' && localStorage.getItem('eduplay_student_session') ? 'exam_management' : 'dashboard')
  );
  const [userRole, setUserRole] = useState<UserRole>(
    () => initialSso?.role || (typeof window !== 'undefined' && localStorage.getItem('eduplay_student_session') ? 'student' : 'teacher')
  );
  const [gameInitialTab, setGameInitialTab] = useState<'games' | 'store'>('games');
  
  // Isolated Teacher Session State
  const [teacherEmail, setTeacherEmail] = useState<string>(
    () =>
      initialSso?.email ||
      (typeof window !== 'undefined' ? localStorage.getItem('eduplay_teacher_email') : null) ||
      'vanquan18189@gmail.com'
  );
  const [teacherName, setTeacherName] = useState<string>(() => {
    if (initialSso?.name) return initialSso.name;
    if (typeof window !== 'undefined') {
      const email = localStorage.getItem('eduplay_teacher_email') || 'vanquan18189@gmail.com';
      const saved = localStorage.getItem('eduplay_teacher_name');
      return resolveTeacherNameByEmail(email, saved);
    }
    return 'Thầy Văn Quân';
  });

  // Isolated Student Session State
  const [currentStudent, setCurrentStudent] = useState<StudentRecord | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const saved = localStorage.getItem('eduplay_student_session');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [currentGrade, setCurrentGrade] = useState<string>('Khối 3');
  const [currentClass, setCurrentClass] = useState<string>('Lớp 3A');
  const [isApiKeyModalOpen, setIsApiKeyModalOpen] = useState(false);

  // Application Data States
  const [dashboardStats, setDashboardStats] = useState(INITIAL_DASHBOARD_STATS);
  const [activityLogs, setActivityLogs] = useState(INITIAL_ACTIVITY_LOGS);

  const [lessons5E, setLessons5E] = useState<Lesson5EPlan[]>(() => getLocalCachedLessons());
  const [examPapers, setExamPapers] = useState<ExamPaper[]>(() => getLocalCachedExams());
  const [assignments, setAssignments] = useState<HomeworkAssignment[]>(() => getLocalCachedAssignments());
  const [questionBank, setQuestionBank] = useState<QuestionItem[]>(() => getLocalCachedQuestions());
  const [games, setGames] = useState<GameItem[]>(() => getLocalCachedGames());
  const [userAccounts, setUserAccounts] = useState<UserAccount[]>(INITIAL_USERS);
  const [isUseQuestionBankModalOpen, setIsUseQuestionBankModalOpen] = useState(false);
  const [gameRoomConfigData, setGameRoomConfigData] = useState<{
    isOpen: boolean;
    id?: string;
    title: string;
    subject: string;
    grade: string;
    classInfo?: string;
    maxPlayers?: number;
    status?: 'open' | 'closed';
    timePerQuestion?: string;
    isTimeLimited?: boolean;
    questions: QuestionItem[];
  } | null>(null);
  const [toastNotification, setToastNotification] = useState<{
    id: number;
    title: string;
    message: string;
    type: 'success' | 'info' | 'error';
  } | null>(null);

  // Sync browser back/forward navigation for /lesson/[id] and /game/[id] routes
  useEffect(() => {
    const handlePopState = () => {
      const nextLessonId = extractLessonIdFromPath();
      const nextGameId = extractGameIdFromPath();
      setPublicLessonId(nextLessonId);
      setPublicGameId(nextGameId);
      if (nextLessonId || nextGameId) {
        setShowPortal(false);
      } else {
        setShowPortal(true);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Lắng nghe sự kiện postMessage 'PK_TRUC_KHANG_SSO_LOGIN' để tự động đăng nhập liên thông ngay lập tức
  useEffect(() => {
    const handleSsoPostMessage = (event: MessageEvent) => {
      const data = event?.data;
      if (
        !data ||
        typeof data !== 'object' ||
        (data.type !== 'PK_TRUC_KHANG_SSO_LOGIN' &&
          data.type !== 'SSO_AUTO_LOGIN' &&
          data.autologin !== true &&
          data.auto_login !== true)
      ) {
        return;
      }

      const payloadObj = data.payload && typeof data.payload === 'object' ? data.payload : {};
      const userObj = data.user && typeof data.user === 'object' ? data.user : payloadObj;
      let email = String(
        userObj.email || data.sso_email || data.email || payloadObj.sso_email || ''
      ).trim();
      let name = String(
        userObj.name ||
          userObj.displayName ||
          data.sso_name ||
          data.name ||
          payloadObj.sso_name ||
          ''
      ).trim();
      let role = String(
        userObj.role || data.sso_role || data.role || payloadObj.sso_role || ''
      ).trim();
      const rawTab =
        String(data.tab || data.module || payloadObj.tab || payloadObj.module || '').trim() ||
        new URLSearchParams(window.location.search).get('tab') ||
        new URLSearchParams(window.location.search).get('module') ||
        'assignment';

      const rawToken = String(
        data.sso_token || data.ssoToken || data.token || payloadObj.sso_token || ''
      ).trim();
      if (rawToken) {
        const decoded = decodeUtf8Base64(rawToken);
        if (decoded) {
          email = email || String(decoded.email || decoded.sso_email || '').trim();
          name = name || String(decoded.name || decoded.sso_name || '').trim();
          role = role || String(decoded.role || decoded.sso_role || '').trim();
        }
      }

      if (!email) return;

      const ssoRes = persistSsoTeacherSession({
        email,
        name,
        role,
        rawTab,
      });

      setTeacherEmail(ssoRes.email);
      setTeacherName(ssoRes.name);
      setUserRole(ssoRes.role);
      setActiveModule(ssoRes.targetModule || 'assignment');
      setShowPortal(false);
      cleanSsoParamsFromUrl();
    };

    const handleNavigateModule = (e: Event) => {
      const customEvent = e as CustomEvent<{ module?: ModuleType }>;
      if (customEvent.detail?.module) {
        setActiveModule(customEvent.detail.module);
      }
    };

    window.addEventListener('message', handleSsoPostMessage);
    window.addEventListener('eduplay_navigate_module', handleNavigateModule);

    // Nếu ứng dụng đang chạy bên trong iframe của cổng Dạy và Học Số, chủ động gửi tín hiệu sẵn sàng nhận SSO
    if (typeof window !== 'undefined' && window.parent && window.parent !== window) {
      try {
        window.parent.postMessage({ type: 'PK_TRUC_KHANG_REQUEST_SSO' }, '*');
      } catch {}
    }

    return () => {
      window.removeEventListener('message', handleSsoPostMessage);
      window.removeEventListener('eduplay_navigate_module', handleNavigateModule);
    };
  }, []);

  // Initialize and Sync all Firebase collections on mount (skipped during public guest routes)
  useEffect(() => {
    if (publicLessonId || publicGameId) return;
    initializeAndSyncAllCollections().then(res => {
      if (res.success) {
        console.log('Firebase collections sync status:', res.message);
      }
    }).catch(err => {
      console.warn('Firebase collections init warning:', err);
    });
  }, [publicLessonId, publicGameId]);

  // Sync QuestionBank with Firestore Real-time listener (teachers/admin only, skipped on guest/portal/student views)
  useEffect(() => {
    if (publicLessonId || publicGameId || showPortal || userRole === 'student') return;
    const unsubscribe = subscribeToQuestionsFromFirestore(
      (loadedQuestions) => {
        if (loadedQuestions && loadedQuestions.length > 0) {
          setQuestionBank(loadedQuestions);
          setDashboardStats(prev => ({ ...prev, totalQuestions: loadedQuestions.length }));
        }
      },
      (err) => {
        console.warn('Firestore live subscription fallback active:', err);
      }
    );

    return () => unsubscribe();
  }, [publicLessonId, publicGameId, showPortal, userRole]);

  // Sync ExamPapers with Firestore Real-time listener
  useEffect(() => {
    if (publicLessonId || publicGameId || showPortal) return;
    const unsubscribe = subscribeToExamsFromFirestore(
      (loadedExams) => {
        if (loadedExams && loadedExams.length > 0) {
          setExamPapers(loadedExams);
          setDashboardStats(prev => ({ ...prev, totalExams: loadedExams.length }));
        }
      },
      (err) => {
        console.warn('Firestore live exams subscription fallback active:', err);
      }
    );

    return () => unsubscribe();
  }, [publicLessonId, publicGameId, showPortal]);

  // Sync HomeworkAssignments with Firestore Real-time listener
  useEffect(() => {
    if (publicLessonId || publicGameId || showPortal) return;
    const unsubscribe = subscribeToAssignmentsFromFirestore(
      (loadedAssignments) => {
        if (loadedAssignments && loadedAssignments.length > 0) {
          setAssignments(loadedAssignments);
          setDashboardStats(prev => ({ ...prev, pendingAssignments: loadedAssignments.length }));
        }
      },
      (err) => {
        console.warn('Firestore live assignments subscription fallback active:', err);
      }
    );

    return () => unsubscribe();
  }, [publicLessonId, publicGameId, showPortal]);

  // Sync Games with Firestore Real-time listener
  useEffect(() => {
    if (publicLessonId || publicGameId || showPortal) return;
    const unsubscribe = subscribeToGamesFromFirestore(
      (loadedGames) => {
        if (loadedGames && loadedGames.length > 0) {
          setGames(loadedGames);
        }
      },
      (err) => {
        console.warn('Firestore live games subscription fallback active:', err);
      }
    );

    return () => unsubscribe();
  }, [publicLessonId, publicGameId, showPortal]);

  // Sync Lessons with Firestore Real-time listener
  useEffect(() => {
    if (publicLessonId || publicGameId || showPortal) return;
    const unsubscribe = subscribeToLessonsFromFirestore(
      (loadedLessons) => {
        if (loadedLessons && loadedLessons.length > 0) {
          setLessons5E(loadedLessons);
        }
      },
      (err) => {
        console.warn('Firestore live lessons subscription fallback active:', err);
      }
    );

    return () => unsubscribe();
  }, [publicLessonId, publicGameId, showPortal]);

  // Global Toast Notification Listener
  useEffect(() => {
    const handleToastEvent = (e: any) => {
      if (e.detail) {
        setToastNotification({
          id: Date.now(),
          title: e.detail.title || 'Thông báo hệ thống',
          message: e.detail.message || '',
          type: e.detail.type || 'success'
        });
        const timer = setTimeout(() => {
          setToastNotification(null);
        }, 4000);
        return () => clearTimeout(timer);
      }
    };

    window.addEventListener('eduplay_toast', handleToastEvent);
    return () => {
      window.removeEventListener('eduplay_toast', handleToastEvent);
    };
  }, []);

  // RBAC Access Guard: Prevent unauthorized module access
  useEffect(() => {
    if (userRole === 'student') {
      if (activeModule === 'question_bank' || activeModule === 'user_management') {
        setActiveModule('dashboard');
      }
    }
  }, [userRole, activeModule]);

  // Sync Firebase Auth state with Teacher session only (never override student, SSO, or anonymous guest sessions)
  useEffect(() => {
    if (!auth) return;
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user && user.email) {
        setTeacherEmail(user.email);
        localStorage.setItem('eduplay_teacher_email', user.email);
        const resolvedName = resolveTeacherNameByEmail(user.email, user.displayName);
        setTeacherName(resolvedName);
        localStorage.setItem('eduplay_teacher_name', resolvedName);
      } else if (!user) {
        const isSsoActive =
          localStorage.getItem('eduplay_sso_authenticated') === 'true' ||
          sessionStorage.getItem('eduplay_sso_authenticated') === 'true';
        const ssoEmail =
          localStorage.getItem('eduplay_teacher_email') ||
          sessionStorage.getItem('eduplay_teacher_email');
        if (isSsoActive && ssoEmail) {
          const ssoName =
            localStorage.getItem('eduplay_teacher_name') ||
            sessionStorage.getItem('eduplay_teacher_name');
          setTeacherEmail(ssoEmail);
          setTeacherName(resolveTeacherNameByEmail(ssoEmail, ssoName));
          return;
        }

        // Clear cached stale user profile on explicit logout
        const defaultEmail = 'vanquan18189@gmail.com';
        const defaultName = resolveTeacherNameByEmail(defaultEmail);
        setTeacherEmail(defaultEmail);
        setTeacherName(defaultName);
        localStorage.removeItem('eduplay_teacher_email');
        localStorage.removeItem('eduplay_teacher_name');
        localStorage.removeItem('eduplay_teacher_profile');
      }
    });
    return () => unsubscribe();
  }, []);

  // Sync live teacher updates across the application
  useEffect(() => {
    const handleTeachersUpdated = (e: any) => {
      const teachers = e.detail?.teachers;
      const resolved = resolveTeacherNameByEmail(teacherEmail, null, teachers);
      if (resolved && resolved !== teacherName) {
        setTeacherName(resolved);
        localStorage.setItem('eduplay_teacher_name', resolved);
      }
    };

    window.addEventListener('eduplay_teachers_updated', handleTeachersUpdated);
    return () => {
      window.removeEventListener('eduplay_teachers_updated', handleTeachersUpdated);
    };
  }, [teacherEmail, teacherName]);

  // Save Handlers with Live Activity Logs & Stat Updates

  const handleSaveLesson5E = async (lesson: Lesson5EPlan) => {
    setLessons5E((prev) => {
      const exists = prev.find((item) => item.id === lesson.id);
      if (exists) {
        return prev.map((item) => (item.id === lesson.id ? lesson : item));
      }
      return [lesson, ...prev];
    });

    setDashboardStats((prev) => ({ ...prev, totalLessons: prev.totalLessons + 1 }));
    addActivityLog('Bài giảng 5E', `Đã phát hành bài giảng mới: "${lesson.title}"`);

    try {
      await saveLessonToFirestore(lesson);
    } catch (err) {
      console.warn('Lỗi khi lưu bài giảng lên Firestore:', err);
    }
  };

  const handleDeleteLesson5E = async (id: string) => {
    setLessons5E((prev) => prev.filter((item) => item.id !== id));

    try {
      await deleteLessonFromFirestore(id);
    } catch (err) {
      console.warn('Lỗi khi xóa bài giảng khỏi Firestore:', err);
    }
  };

  const handleSaveExam = async (exam: ExamPaper) => {
    setExamPapers((prev) => {
      const exists = prev.find((item) => item.id === exam.id);
      if (exists) {
        return prev.map((item) => (item.id === exam.id ? exam : item));
      }
      return [exam, ...prev];
    });

    setDashboardStats((prev) => ({ ...prev, totalExams: prev.totalExams + 1 }));
    addActivityLog('Đề kiểm tra', `Đã tạo đề thi mới: "${exam.title}" (${exam.questions?.length || 0} câu)`);

    try {
      await saveExamToFirestore(exam);
    } catch (err) {
      console.warn('Lỗi khi lưu đề kiểm tra lên Firestore:', err);
    }
  };

  const handleDeleteExam = async (id: string) => {
    setExamPapers((prev) => prev.filter((item) => item.id !== id));

    try {
      await deleteExamFromFirestore(id);
    } catch (err) {
      console.warn('Lỗi khi xóa đề kiểm tra khỏi Firestore:', err);
    }
  };

  const handleSaveAssignment = async (assignment: HomeworkAssignment) => {
    setAssignments((prev) => {
      const exists = prev.find((item) => item.id === assignment.id);
      if (exists) {
        return prev.map((item) => (item.id === assignment.id ? assignment : item));
      }
      return [assignment, ...prev];
    });

    setDashboardStats((prev) => ({ ...prev, pendingAssignments: prev.pendingAssignments + 1 }));
    addActivityLog('Bài tập về nhà', `Đã phát hành bài tập mới cho lớp ${assignment.targetClass}`);

    try {
      await saveAssignmentToFirestore(assignment);
    } catch (err) {
      console.warn('Lỗi khi lưu bài tập lên Firestore:', err);
    }
  };

  const handleDeleteAssignment = async (id: string) => {
    setAssignments((prev) => prev.filter((item) => item.id !== id));

    try {
      await deleteAssignmentFromFirestore(id);
    } catch (err) {
      console.warn('Lỗi khi xóa bài tập khỏi Firestore:', err);
    }
  };

  const handleSaveGame = async (game: GameItem) => {
    setGames((prev) => {
      const exists = prev.find((item) => item.id === game.id);
      if (exists) {
        return prev.map((item) => (item.id === game.id ? game : item));
      }
      return [game, ...prev];
    });

    addActivityLog('Trò chơi học tập', `Đã lưu trò chơi "${game.title}"`);

    try {
      await saveGameToFirestore(game);
    } catch (err) {
      console.warn('Lỗi khi lưu trò chơi lên Firestore:', err);
    }
  };

  const handleDeleteGame = async (id: string) => {
    setGames((prev) => prev.filter((item) => item.id !== id));

    try {
      await deleteGameFromFirestore(id);
    } catch (err) {
      console.warn('Lỗi khi xóa trò chơi khỏi Firestore:', err);
    }
  };

  const handleSaveQuestion = async (question: QuestionItem) => {
    try {
      await saveQuestionToFirestore(question);
      setDashboardStats((prev) => ({
        ...prev,
        totalQuestions: prev.totalQuestions + (questionBank.some(item => item.id === question.id) ? 0 : 1)
      }));
      addActivityLog('Ngân hàng câu hỏi', `Đã lưu câu hỏi mã ${question.code || question.id}`);
    } catch (e) {
      console.error('Error saving question to Firestore:', e);
      throw e;
    }
  };

  const handleSaveQuestions = async (questionsToSave: QuestionItem[]) => {
    try {
      await saveQuestionsBatchToFirestore(questionsToSave);
      addActivityLog('Ngân hàng câu hỏi', `Đã lưu danh sách ${questionsToSave.length} câu hỏi mới vào CSDL`);
    } catch (e) {
      console.error('Error saving batch questions to Firestore:', e);
      throw e;
    }
  };

  const handleDeleteQuestion = async (id: string) => {
    try {
      setDashboardStats((prev) => ({ ...prev, totalQuestions: Math.max(0, prev.totalQuestions - 1) }));
      addActivityLog('Ngân hàng câu hỏi', `Đã xóa câu hỏi ID: ${id}`);
    } catch (e) {
      console.error('Error updating stats after deleting question:', e);
    }
  };

  const handleBatchDeleteQuestions = async (ids: string[]) => {
    try {
      setDashboardStats((prev) => ({ ...prev, totalQuestions: Math.max(0, prev.totalQuestions - ids.length) }));
      addActivityLog('Ngân hàng câu hỏi', `Đã xóa hàng loạt ${ids.length} câu hỏi khỏi CSDL`);
    } catch (e) {
      console.error('Error updating stats after batch deleting questions:', e);
    }
  };

  const handleSaveUser = (user: UserAccount) => {
    setUserAccounts((prev) => {
      const exists = prev.find((item) => item.id === user.id);
      if (exists) {
        return prev.map((item) => (item.id === user.id ? user : item));
      }
      return [user, ...prev];
    });
  };

  const handleDeleteUser = (id: string) => {
    setUserAccounts((prev) => prev.filter((item) => item.id !== id));
  };

  const addActivityLog = (moduleName: string, action: string) => {
    const newLog: ActivityLog = {
      id: `log-${Date.now()}`,
      user: userRole === 'teacher' ? teacherName : (currentStudent?.name || 'Học Sinh EduPlay'),
      role: userRole,
      action,
      module: moduleName,
      timestamp: 'Vừa xong',
      time: 'Vừa xong'
    };
    setActivityLogs((prev) => [newLog, ...prev.slice(0, 9)]);
  };

  const handleSelectPortal = (
    role: UserRole,
    grade?: string,
    selectedClass?: string,
    userDetails?: { email?: string; name?: string; student?: StudentRecord }
  ) => {
    setUserRole(role);
    if (grade) setCurrentGrade(grade);
    if (selectedClass) setCurrentClass(selectedClass);

    if (role === 'student') {
      setActiveModule('exam_management');
      const stObj: StudentRecord = userDetails?.student || {
        id: 'st-temp-1',
        stt: 1,
        code: '3a1',
        sddcn: '038316001001',
        name: userDetails?.name || 'Hoàng Bảo An',
        fullName: userDetails?.name || 'Hoàng Bảo An',
        gender: 'Nam',
        dob: '15/05/2016',
        className: selectedClass || 'Lớp 3A',
        parentName: 'Phụ huynh',
        phone: '0985608063',
        email: userDetails?.email || 'hs.3a1@quanghungpk1.edu.vn',
        status: 'active',
        conduct: 'Tốt',
        avgScore: 9.0,
        avatar: '🐰',
        coins: 1000
      };
      setCurrentStudent(stObj);
      localStorage.setItem('eduplay_student_session', JSON.stringify(stObj));
    } else {
      if (userDetails?.email) {
        setTeacherEmail(userDetails.email);
        localStorage.setItem('eduplay_teacher_email', userDetails.email);
      }
      if (userDetails?.name) {
        setTeacherName(userDetails.name);
        localStorage.setItem('eduplay_teacher_name', userDetails.name);
      }
    }
    setShowPortal(false);
  };

  const handleLogout = async () => {
    try {
      if (auth) {
        await signOut(auth);
      }
    } catch (err) {
      console.warn('Logout error:', err);
    }
    localStorage.removeItem('eduplay_teacher_email');
    localStorage.removeItem('eduplay_teacher_name');
    localStorage.removeItem('eduplay_teacher_profile');
    localStorage.removeItem('eduplay_student_session');
    clearSsoSession();

    setTeacherEmail('vanquan18189@gmail.com');
    setTeacherName(resolveTeacherNameByEmail('vanquan18189@gmail.com'));
    setCurrentStudent(null);
    setShowPortal(true);
    setActiveModule('dashboard');
  };

  useEffect(() => {
    const handleLogoutEvent = () => {
      handleLogout();
    };
    window.addEventListener('eduplay_logout', handleLogoutEvent);
    return () => window.removeEventListener('eduplay_logout', handleLogoutEvent);
  }, []);

  const handleExitPublicLesson = async () => {
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', '/');
    }
    if (auth?.currentUser?.isAnonymous) {
      try {
        await signOut(auth);
      } catch {}
    }
    setPublicLessonId(null);
    setShowPortal(true);
  };

  if (publicGameId) {
    return (
      <ErrorBoundary fallbackTitle="Không thể mở trò chơi công khai">
        <PublicGamePlayerView gameId={publicGameId} />
      </ErrorBoundary>
    );
  }

  if (publicLessonId) {
    return (
      <ErrorBoundary fallbackTitle="Không thể mở bài giảng công khai">
        <PublicLessonPlayerView
          lessonId={publicLessonId}
          onGoHome={handleExitPublicLesson}
        />
      </ErrorBoundary>
    );
  }

  if (showPortal) {
    return <PortalView onSelectPortal={handleSelectPortal} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col font-sans antialiased selection:bg-indigo-500 selection:text-white">
      
      {/* Header Bar */}
      <Header
        userRole={userRole}
        currentUserName={userRole === 'student' ? (currentStudent?.name || 'Hoàng Bảo An') : teacherName}
        isApiKeyModalOpen={isApiKeyModalOpen}
        setIsApiKeyModalOpen={setIsApiKeyModalOpen}
      />

      {/* Main Body with Sidebar + Content Area */}
      <div className="flex-1 flex items-stretch overflow-x-auto max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 gap-4">
        
        {/* Sidebar Menu */}
        <Sidebar
          activeModule={activeModule}
          onSelectModule={setActiveModule}
          userRole={userRole}
          teacherName={teacherName}
          teacherEmail={teacherEmail}
          currentStudent={currentStudent}
          currentClass={currentClass}
          userName={userRole === 'student' ? (currentStudent?.name || 'Hoàng Bảo An') : teacherName}
          userEmail={teacherEmail}
          onLogout={handleLogout}
        />

        {/* Dynamic Module Content View */}
        <main className="flex-1 min-w-0 h-full">
          <ErrorBoundary fallbackTitle="Không thể tải phân hệ học tập này">
            {(() => {
              const safeModule = (userRole === 'student' && (activeModule === 'question_bank' || activeModule === 'user_management'))
                ? 'dashboard'
                : activeModule;

              if (safeModule === 'dashboard') {
                return (
                  <DashboardModule
                    stats={dashboardStats}
                    activityLogs={activityLogs}
                    logs={activityLogs}
                    onNavigate={setActiveModule}
                    userRole={userRole}
                    currentUserName={userRole === 'student' ? (currentStudent?.name || 'Hoàng Bảo An') : teacherName}
                    currentStudent={currentStudent}
                    currentClass={currentClass}
                    assignments={assignments}
                    exams={examPapers}
                    lessons={lessons5E}
                  />
                );
              }

              if (safeModule === 'lesson_5e') {
                return userRole === 'student' ? (
                  <StudentELearning
                    lessons={lessons5E}
                    currentUserId={currentStudent?.code || 'u-4'}
                    currentUserName={currentStudent?.name || 'Lê Minh Anh'}
                    currentClass={currentClass}
                  />
                ) : (
                  <Lesson5EModule
                    lessons={lessons5E}
                    onSaveLesson={handleSaveLesson5E}
                    onDeleteLesson={handleDeleteLesson5E}
                    userRole={userRole}
                  />
                );
              }

              if (safeModule === 'exam_management') {
                return userRole === 'student' ? (
                  <StudentExamModule
                    exams={examPapers}
                    currentUserId={currentStudent?.code || 'u-4'}
                    currentUserName={currentStudent?.name || 'Lê Minh Anh'}
                  />
                ) : (
                  <ExamManagementModule
                    exams={examPapers}
                    questionsBank={questionBank}
                    onSaveExam={handleSaveExam}
                    onDeleteExam={handleDeleteExam}
                    userRole={userRole}
                  />
                );
              }

              if (safeModule === 'assignment') {
                return userRole === 'student' ? (
                  <StudentAssignmentModule
                    assignments={assignments}
                    onSaveAssignment={handleSaveAssignment}
                    currentUserId={currentStudent?.code || 'u-4'}
                    currentUserName={currentStudent?.name || 'Lê Minh Anh'}
                  />
                ) : (
                  <AssignmentModule
                    assignments={assignments}
                    onSaveAssignment={handleSaveAssignment}
                    onDeleteAssignment={handleDeleteAssignment}
                    userRole={userRole}
                  />
                );
              }

              if (safeModule === 'interactive_games') {
                return (
                  <InteractiveGamesModule
                    games={games}
                    userRole={userRole}
                    currentUserId={currentStudent?.id || 'u-4'}
                    currentUserName={currentStudent?.name || 'Lê Minh Anh'}
                    initialTab={gameInitialTab}
                    onOpenUseQuestionBankModal={() => setIsUseQuestionBankModalOpen(true)}
                    onOpenEditGameRoom={(game) => {
                      setGameRoomConfigData({
                        isOpen: true,
                        id: game.id,
                        title: game.title,
                        subject: game.subject,
                        grade: game.grade,
                        classInfo: game.classInfo,
                        maxPlayers: game.maxPlayers || 10,
                        status: game.status || 'open',
                        timePerQuestion: game.timePerQuestion || '10 giây / câu (Nhanh tay lẹ mắt)',
                        isTimeLimited: game.isTimeLimited ?? true,
                        questions: game.questions.map((q: any) => ({
                          id: q.id,
                          code: 'Q00',
                          subject: game.subject,
                          grade: game.grade,
                          level: 'nhan_biet' as any,
                          type: q.type || 'trac_nghiem',
                          question: q.question || q.content,
                          content: q.content || q.question,
                          options: q.options || [],
                          answer: q.answer || q.correctAnswer,
                          correctAnswer: q.correctAnswer || q.answer,
                          explanation: q.explanation || '',
                          statements: q.statements || [],
                          matchingPairs: q.matchingPairs || [],
                          classificationItems: q.classificationItems || [],
                          classificationGroups: q.classificationGroups || []
                        }))
                      });
                    }}
                    onDeleteGame={(id) => {
                      handleDeleteGame(id);
                      setToastNotification({
                        id: Date.now(),
                        title: 'Đã xóa',
                        message: 'Đã xóa phòng thi đấu thành công khỏi CSDL',
                        type: 'success'
                      });
                    }}
                    onUpdateGame={(updatedGame) => {
                      handleSaveGame(updatedGame);
                      setToastNotification({
                        id: Date.now(),
                        title: 'Cập nhật',
                        message: 'Đã cập nhật trạng thái phòng thi đấu lên CSDL',
                        type: 'success'
                      });
                    }}
                  />
                );
              }

              if (safeModule === 'hoc_ba_so') {
                return (
                  <HocBaSoModule
                    userRole={userRole}
                    exams={examPapers}
                    assignments={assignments}
                    lessons={lessons5E}
                    games={games}
                    currentStudent={currentStudent}
                  />
                );
              }

              if (safeModule === 'digital_resource_portal') {
                return (
                  <DigitalResourcePortal
                    currentUser={{
                      email: teacherEmail,
                      name: teacherName,
                      displayName: teacherName,
                      role: userRole,
                      uid: auth?.currentUser?.uid || teacherEmail,
                    }}
                  />
                );
              }

              if (safeModule === 'question_bank' && userRole !== 'student') {
                return (
                  <QuestionBankModule
                    questions={questionBank}
                    onSaveQuestion={handleSaveQuestion}
                    onSaveQuestions={handleSaveQuestions}
                    onDeleteQuestion={handleDeleteQuestion}
                    onBatchDeleteQuestions={handleBatchDeleteQuestions}
                    userRole={userRole}
                    onAssignHomework={(config) => {
                      const newAssignment: HomeworkAssignment = {
                        id: `hw-bank-${Date.now()}`,
                        title: config.title,
                        subject: config.subject,
                        grade: config.grade,
                        targetClass: config.classes.join(', '),
                        dueDate: config.dueDate,
                        description: `Bài tập tự luyện môn ${config.subject} gồm ${config.selectedQuestions.length} câu hỏi chuẩn sư phạm.`,
                        questions: config.selectedQuestions,
                        totalStudents: 35 * (config.classes.length || 1),
                        completedCount: 0,
                        submissions: [],
                        createdAt: new Date().toISOString()
                      };
                      handleSaveAssignment(newAssignment);
                    }}
                    onCreateExam={(examData) => {
                      const newExam: ExamPaper = {
                        id: `TEST-${Date.now().toString().slice(-5)}`,
                        title: examData.title,
                        subject: examData.subject,
                        grade: examData.grade,
                        durationMinutes: 15,
                        matrix: {
                          nhanBiet: examData.questions.filter((q: any) => q.level === 'nhan_biet').length,
                          thongHieu: examData.questions.filter((q: any) => q.level === 'thong_hieu').length,
                          vanDung: examData.questions.filter((q: any) => q.level === 'van_dung').length,
                          vanDungCao: examData.questions.filter((q: any) => q.level === 'van_dung_cao').length
                        },
                        questions: examData.questions,
                        createdBy: teacherName,
                        createdAt: new Date().toISOString(),
                        status: 'published',
                        targetClass: examData.targetClasses.join(', '),
                        examType: 'Thường xuyên',
                        submissionsCount: 0,
                        totalStudents: 35
                      };
                      handleSaveExam(newExam);
                    }}
                    onCreateGame={(gameData) => {
                      const newGame: GameItem = {
                        id: `game-${Date.now()}`,
                        title: gameData.title || `Trò chơi tương tác môn ${gameData.subject || 'Công nghệ'}`,
                        type: 'speed_quiz',
                        subject: gameData.subject || 'Công nghệ',
                        grade: gameData.grade || 'Khối 3',
                        description: `Trò chơi học tập trực tuyến tạo từ Ngân hàng câu hỏi (${gameData.questions?.length || 0} câu).`,
                        questions: (gameData.questions || []).map((q: any) => ({
                          id: q.id,
                          type: q.type,
                          question: q.question || q.content,
                          content: q.content || q.question,
                          options: q.options || [],
                          answer: q.answer || q.correctAnswer,
                          correctAnswer: q.correctAnswer || q.answer,
                          explanation: q.explanation || '',
                          statements: q.statements || [],
                          matchingPairs: q.matchingPairs || [],
                          classificationItems: q.classificationItems || [],
                          classificationGroups: q.classificationGroups || []
                        })),
                        playersCount: 0,
                        status: 'open'
                      };
                      handleSaveGame(newGame);
                      setActiveModule('interactive_games');
                      setToastNotification({
                        id: Date.now(),
                        title: 'Thành công',
                        message: `Đã tạo trò chơi "${newGame.title}" và lưu vào cơ sở dữ liệu!`,
                        type: 'success'
                      });
                    }}
                    onNavigate={(mod) => setActiveModule(mod as any)}
                  />
                );
              }

              if (safeModule === 'user_management' && userRole !== 'student') {
                return (
                  <UserManagementModule
                    users={userAccounts}
                    onSaveUser={handleSaveUser}
                    onDeleteUser={handleDeleteUser}
                    userRole={userRole}
                  />
                );
              }

              return null;
            })()}
          </ErrorBoundary>
        </main>
      </div>

      {/* Floating AI Assistant (Student vs Teacher) */}
      {userRole === 'student' ? (
        <StudentAssistantChat />
      ) : (
        <FloatingAssistant userRole={userRole} />
      )}

      {/* Reward Popup Toast with Quick Store Navigation */}
      <RewardToastNotification
        onNavigateToStore={() => {
          setGameInitialTab('store');
          setActiveModule('interactive_games');
          setTimeout(() => {
            window.dispatchEvent(new CustomEvent('eduplay_open_game_store'));
          }, 50);
        }}
      />

      {/* Global Toast Notification */}
      {toastNotification && (
        <div className="fixed bottom-6 right-6 z-50 animate-bounce-in max-w-sm w-full">
          <div className="bg-slate-900/95 backdrop-blur-md text-white p-4 rounded-2xl shadow-2xl border border-slate-700/80 flex items-start gap-3">
            <div className="p-2 rounded-xl bg-teal-500/20 text-teal-300 shrink-0">
              {toastNotification.type === 'success' ? (
                <CheckCircle2 className="w-5 h-5 text-teal-400" />
              ) : toastNotification.type === 'error' ? (
                <AlertCircle className="w-5 h-5 text-rose-400" />
              ) : (
                <Info className="w-5 h-5 text-sky-400" />
              )}
            </div>
            <div className="flex-1 min-w-0 pt-0.5">
              <h4 className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                {toastNotification.title}
              </h4>
              <p className="text-xs text-slate-300 font-medium mt-0.5 leading-relaxed">
                {toastNotification.message}
              </p>
            </div>
            <button
              onClick={() => setToastNotification(null)}
              className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Use Question Bank Modal for Interactive Games */}
      <UseQuestionBankModal
        isOpen={isUseQuestionBankModalOpen}
        onClose={() => setIsUseQuestionBankModalOpen(false)}
        questions={questionBank}
        onOpenGameRoomConfig={(config) => {
          setGameRoomConfigData({ isOpen: true, ...config });
        }}
        onCreateGame={(gameData) => {
          const newGame: GameItem = {
            id: `game-${Date.now()}`,
            title: gameData.title,
            type: 'speed_quiz',
            subject: gameData.subject,
            grade: gameData.grade,
            description: `Trò chơi tương tác tạo từ Ngân hàng câu hỏi (${gameData.questions.length} câu).`,
            questions: gameData.questions.map((q: any) => ({
              id: q.id,
              type: q.type,
              question: q.question || q.content,
              content: q.content || q.question,
              options: q.options || [],
              answer: q.answer || q.correctAnswer,
              correctAnswer: q.correctAnswer || q.answer,
              explanation: q.explanation || '',
              statements: q.statements || [],
              matchingPairs: q.matchingPairs || [],
              classificationItems: q.classificationItems || [],
              classificationGroups: q.classificationGroups || []
            })),
            playersCount: 0
          };
          handleSaveGame(newGame);
          setIsUseQuestionBankModalOpen(false);
          setToastNotification({
            id: Date.now(),
            title: 'Thành công',
            message: `Đã tạo trò chơi Quizzi thành công từ ${gameData.questions.length} câu hỏi ngân hàng và lưu CSDL!`,
            type: 'success'
          });
        }}
      />

      {/* Game Room Configuration Modal */}
      <GameRoomConfigModal
        isOpen={Boolean(gameRoomConfigData?.isOpen)}
        onClose={() => setGameRoomConfigData(null)}
        initialData={gameRoomConfigData}
        onSaveGameRoom={(savedGame) => {
          const isExisting = games.some(g => g.id === savedGame.id);
          handleSaveGame(savedGame);
          if (isExisting) {
            setToastNotification({
              id: Date.now(),
              title: 'Thành công',
              message: `Đã cập nhật phòng trò chơi "${savedGame.title}" thành công lên CSDL!`,
              type: 'success'
            });
          } else {
            setToastNotification({
              id: Date.now(),
              title: 'Thành công',
              message: `Đã tạo phòng trò chơi trực quan thành công với ${savedGame.questions.length} câu hỏi và lưu CSDL!`,
              type: 'success'
            });
          }
          setActiveModule('interactive_games');
        }}
      />

    </div>
  );
}

export default App;
