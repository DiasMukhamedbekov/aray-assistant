import React, { useState, useEffect, useMemo, useRef } from 'react'
import {
  Calendar as CalendarIcon,
  CheckSquare,
  Home,
  Settings,
  Plus,
  X,
  ChevronLeft,
  ChevronRight,
  Check,
  Clock,
  Droplets,
  Download,
  Lock,
  LogOut,
  Wind,
  Volume2,
  Pause,
  Play,
  Sparkles,
  Trash2,
  Pencil,
  RotateCcw,
  SkipBack,
  SkipForward,
  Repeat,
  Repeat1,
  Shuffle,
  ListMusic,
  Music,
  Square,
  BookOpen,
  ArrowRightCircle,
  Heart,
} from 'lucide-react'
import { supabase } from './lib/supabase'
import { RELAX_TRACKS } from './data/relaxTracks'

// ---- Утилиты дат ----
const toISO = (d) => {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}
const parseISO = (s) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}
const addDays = (dateStr, n) => {
  const d = parseISO(dateStr)
  d.setDate(d.getDate() + n)
  return toISO(d)
}
const diffDays = (aStr, bStr) =>
  Math.round((parseISO(bStr) - parseISO(aStr)) / 86400000)

const formatTimer = (sec) => {
  const s = Math.max(0, Math.floor(sec))
  const m = Math.floor(s / 60)
  const rem = s % 60
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`
}

const MONTHS_RU = [
  'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
  'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь',
]
const WEEKDAYS_RU = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']

const PLAYBACK_MODES = [
  { id: 'repeat-one', label: 'Повтор трека', Icon: Repeat1 },
  { id: 'once', label: 'Один раз', Icon: Repeat },
  { id: 'all', label: 'Весь список', Icon: ListMusic },
  { id: 'shuffle', label: 'Вразброс', Icon: Shuffle },
]

const JOURNAL_CATEGORIES = [
  { id: 'all', label: 'Все' },
  { id: 'wish', label: 'Желания' },
  { id: 'dream', label: 'Мечты' },
  { id: 'thought', label: 'Мысли' },
  { id: 'gratitude', label: 'Благодарности' },
  { id: 'goal', label: 'Цели' },
]

const JOURNAL_STORAGE_KEY = 'bubu_journal'

const getTimeGreetingParts = (name) => {
  const cleanName = name || 'Bubu 💜'
  const h = new Date().getHours()
  if (h >= 5 && h < 12) return { title: `Доброго утречка, ${cleanName}!`, subtitle: 'Как спалось?' }
  if (h >= 12 && h < 17) return { title: `Добрый день, ${cleanName}!`, subtitle: 'Я рада тебя видеть.' }
  if (h >= 17 && h < 23) return { title: `Добрый вечер, ${cleanName}!`, subtitle: 'Как день проходит?' }
  return { title: `Доброй ночи, ${cleanName}!`, subtitle: 'Готовишься ко сну?' }
}

function BubuPerchMascot({ isDark }) {
  return (
    <div className="flex flex-col items-center -mb-5 relative z-20 select-none pointer-events-none">
      <div className="relative flex items-end">
        <div className="relative bubu-float">
          <img
            src="/avatar-bubu.png"
            alt="Bubu"
            className={`w-20 h-20 rounded-3xl object-cover border-2 shadow-lg ${
              isDark ? 'border-[#5a4382] bg-[#1c1724]' : 'border-purple-200 bg-white'
            }`}
          />
          {/* Анимированная машущая лапка на верхнем крае рамки */}
          <svg
            viewBox="0 0 44 44"
            className="w-9 h-9 -ml-2 mb-1 bubu-wave drop-shadow"
            aria-hidden="true"
          >
            <path
              d="M12 34 C9 25, 11 14, 15 11 C18 9, 20 13, 19 19 C21 12, 24 9, 27 11 C29 13, 28 20, 26 24 C29 19, 33 18, 35 21 C36 24, 33 32, 27 37 C22 41, 15 40, 12 34 Z"
              fill={isDark ? '#60a5fa' : '#3b82f6'}
              stroke={isDark ? '#1c1724' : '#ffffff'}
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </div>
    </div>
  )
}

export default function App() {
  const [session, setSession] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)

  // Auth form
  const [isSignUp, setIsSignUp] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authError, setAuthError] = useState('')
  const [authMsg, setAuthMsg] = useState('')

  // PIN lock & setup modal
  const [isLocked, setIsLocked] = useState(false)
  const [pinInput, setPinInput] = useState('')
  const [pinError, setPinError] = useState('')
  const [showPinModal, setShowPinModal] = useState(false)
  const [newPinValue, setNewPinValue] = useState('')
  const [pinSetupError, setPinSetupError] = useState('')

  // App state
  const [tab, setTab] = useState('today')
  const [dataLoading, setDataLoading] = useState(false)
  const [settings, setSettings] = useState({
    display_name: 'Bubu 💜',
    rotation_start_date: toISO(new Date()),
    shift_hours: 11,
    pin_enabled: false,
    pin_hash: '',
  })
  const [cycles, setCycles] = useState([])
  const [overrides, setOverrides] = useState({})
  const [tasks, setTasks] = useState([])

  // Journal state
  const [journal, setJournal] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(JOURNAL_STORAGE_KEY) || '[]')
    } catch {
      return []
    }
  })
  const [journalCloudReady, setJournalCloudReady] = useState(false)
  const [journalFilter, setJournalFilter] = useState('all')
  const [showJournalModal, setShowJournalModal] = useState(false)
  const [editingNote, setEditingNote] = useState(null)
  const [noteForm, setNoteForm] = useState({ category: 'wish', title: '', body: '' })

  const writeLocalJournal = (items) => {
    try {
      localStorage.setItem(JOURNAL_STORAGE_KEY, JSON.stringify(items))
    } catch {}
  }

  // Theme
  const todayStr = toISO(new Date())
  const [themeMode, setThemeMode] = useState(() => {
    try {
      return localStorage.getItem('aray_theme') || 'system'
    } catch {
      return 'system'
    }
  })
  const [systemDark, setSystemDark] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false
  )

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (e) => setSystemDark(e.matches)
    setSystemDark(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const isDark = themeMode === 'dark' || (themeMode === 'system' && systemDark)

  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('dark', isDark)
    root.style.backgroundColor = isDark ? '#120f17' : '#faf7f5'
    document.body.style.backgroundColor = isDark ? '#120f17' : '#faf7f5'
    document.body.style.color = isDark ? '#f3eff8' : '#292524'
    const metaTheme = document.querySelector('meta[name="theme-color"]')
    if (metaTheme) metaTheme.setAttribute('content', isDark ? '#120f17' : '#faf7f5')
    try {
      localStorage.setItem('aray_theme', themeMode)
    } catch {}
  }, [isDark, themeMode])

  const ui = useMemo(
    () => ({
      appBg: isDark ? 'bg-[#120f17] text-[#f3eff8]' : 'bg-[#faf7f5] text-stone-800',
      card: isDark
        ? 'bg-[#1c1724] border-[#332942] text-[#f3eff8]'
        : 'bg-white border-stone-100 text-stone-800',
      cardPurple: isDark
        ? 'bg-[#1c1724] border-[#3b2d52] text-[#f3eff8]'
        : 'bg-white border-purple-100 text-stone-800',
      subtle: isDark ? 'bg-[#262030] text-[#e5def2]' : 'bg-stone-50 text-stone-700',
      input: isDark
        ? 'bg-[#251f30] border-[#3c314f] text-[#f3eff8] placeholder:text-[#8c81a1]'
        : 'bg-white border-stone-200 text-stone-800 placeholder:text-stone-400',
      muted: isDark ? 'text-[#a99fb9]' : 'text-stone-400',
      mutedSoft: isDark ? 'text-[#bfb5cf]' : 'text-stone-500',
      accentText: isDark ? 'text-purple-300' : 'text-purple-700',
      accentBadge: isDark ? 'bg-purple-950/80 text-purple-200' : 'bg-purple-50 text-purple-700',
      nav: isDark
        ? 'bg-[#17131f]/95 border-[#332942]'
        : 'bg-white/95 border-purple-100',
      sheet: isDark ? 'bg-[#1c1724] text-[#f3eff8]' : 'bg-white text-stone-800',
    }),
    [isDark]
  )

  // Calendar UI
  const [calMonth, setCalMonth] = useState(() => {
    const d = new Date()
    return new Date(d.getFullYear(), d.getMonth(), 1)
  })
  const [selectedDay, setSelectedDay] = useState(null)

  // Task UI
  const [taskFilter, setTaskFilter] = useState('today')
  const [showAddModal, setShowAddModal] = useState(false)
  const [newTaskTitle, setNewTaskTitle] = useState('')
  const [newTaskDate, setNewTaskDate] = useState(todayStr)
  const [newTaskTime, setNewTaskTime] = useState('')
  const [newTaskDeadline, setNewTaskDeadline] = useState(false)
  const [editingTask, setEditingTask] = useState(null)

  // Cycle UI
  const [editingCycle, setEditingCycle] = useState(null)
  const [showCycleModal, setShowCycleModal] = useState(false)
  const [cycleForm, setCycleForm] = useState({ start_date: todayStr, end_date: '' })

  // Relax UI
  const [relaxCategory, setRelaxCategory] = useState('all')
  const [currentTrackIdx, setCurrentTrackIdx] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [playbackMode, setPlaybackMode] = useState('all')
  const [volume, setVolume] = useState(0.7)
  const [sleepMinutes, setSleepMinutes] = useState(null)
  const [remainingSec, setRemainingSec] = useState(0)
  const audioRef = useRef(null)
  const FADE_OUT_SEC = 10
  const preFadeVolumeRef = useRef(volume)
  const isFadingRef = useRef(false)
  const stopPlaybackRef = useRef(() => {})

  const currentTrack = RELAX_TRACKS[currentTrackIdx] || RELAX_TRACKS[0]
  const visibleTracks = useMemo(() => {
    if (relaxCategory === 'all') return RELAX_TRACKS
    return RELAX_TRACKS.filter((t) => t.category === relaxCategory)
  }, [relaxCategory])

  useEffect(() => {
    if (!isFadingRef.current) {
      preFadeVolumeRef.current = volume
      if (audioRef.current) audioRef.current.volume = volume
    }
  }, [volume])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio || !currentTrack) return
    audio.src = currentTrack.src
    audio.load()
    if (!isFadingRef.current) {
      audio.volume = preFadeVolumeRef.current ?? volume
    }
    if (isPlaying) {
      audio.play().catch(() => setIsPlaying(false))
    }
  }, [currentTrackIdx])

  useEffect(() => {
    if (remainingSec <= 0) return
    const id = setInterval(() => {
      setRemainingSec((prev) => {
        const next = prev - 1
        const audio = audioRef.current

        if (next > 0 && next <= FADE_OUT_SEC && audio) {
          if (!isFadingRef.current) {
            preFadeVolumeRef.current = audio.volume || volume
            isFadingRef.current = true
          }
          const ratio = next / FADE_OUT_SEC
          audio.volume = Math.max(0, preFadeVolumeRef.current * ratio)
        }

        if (next <= 0) {
          stopPlaybackRef.current()
          return 0
        }
        return next
      })
    }, 1000)
    return () => clearInterval(id)
  }, [remainingSec > 0, volume])

  const pickNextRandomIndex = (curr, total) => {
    if (total <= 1) return 0
    let next = Math.floor(Math.random() * total)
    if (next === curr) next = (curr + 1) % total
    return next
  }

  const restoreVolumeAfterFade = () => {
    isFadingRef.current = false
    if (audioRef.current) {
      audioRef.current.volume = preFadeVolumeRef.current ?? volume
    }
  }

  const playTrackByIndex = (idx) => {
    const audio = audioRef.current
    if (!audio) return
    if (idx === currentTrackIdx) {
      if (isPlaying) {
        audio.pause()
        setIsPlaying(false)
      } else {
        audio.play().then(() => setIsPlaying(true)).catch(() => {})
      }
      return
    }
    setCurrentTrackIdx(idx)
    setIsPlaying(true)
  }

  const togglePlayPause = () => {
    const audio = audioRef.current
    if (!audio) return
    if (isPlaying) {
      audio.pause()
      setIsPlaying(false)
    } else {
      if (!audio.src && currentTrack) audio.src = currentTrack.src
      audio.play().then(() => setIsPlaying(true)).catch(() => {})
    }
  }

  const stopPlayback = () => {
    const audio = audioRef.current
    if (audio) {
      audio.pause()
      audio.currentTime = 0
    }
    restoreVolumeAfterFade()
    setIsPlaying(false)
    setSleepMinutes(null)
    setRemainingSec(0)
  }

  stopPlaybackRef.current = stopPlayback

  const playPrev = () => {
    if (!RELAX_TRACKS.length) return
    setCurrentTrackIdx((i) => (i - 1 + RELAX_TRACKS.length) % RELAX_TRACKS.length)
    setIsPlaying(true)
  }

  const playNext = () => {
    if (!RELAX_TRACKS.length) return
    if (playbackMode === 'shuffle') {
      setCurrentTrackIdx((i) => pickNextRandomIndex(i, RELAX_TRACKS.length))
    } else {
      setCurrentTrackIdx((i) => (i + 1) % RELAX_TRACKS.length)
    }
    setIsPlaying(true)
  }

  const handleTrackEnded = () => {
    const audio = audioRef.current
    if (!audio || !RELAX_TRACKS.length) return

    if (playbackMode === 'repeat-one') {
      audio.currentTime = 0
      audio.play().catch(() => {})
      return
    }
    if (playbackMode === 'once') {
      audio.pause()
      audio.currentTime = 0
      restoreVolumeAfterFade()
      setIsPlaying(false)
      return
    }
    if (playbackMode === 'shuffle') {
      setCurrentTrackIdx((i) => pickNextRandomIndex(i, RELAX_TRACKS.length))
      setIsPlaying(true)
      return
    }
    if (currentTrackIdx + 1 < RELAX_TRACKS.length) {
      setCurrentTrackIdx((i) => i + 1)
      setIsPlaying(true)
    } else {
      audio.pause()
      audio.currentTime = 0
      restoreVolumeAfterFade()
      setIsPlaying(false)
    }
  }

  const startSleepTimer = (mins) => {
    restoreVolumeAfterFade()
    if (sleepMinutes === mins && remainingSec > 0) {
      setSleepMinutes(null)
      setRemainingSec(0)
      return
    }
    preFadeVolumeRef.current = volume
    setSleepMinutes(mins)
    setRemainingSec(mins * 60)
  }

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !currentTrack) return
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: 'Релакс · Личный помощник',
        album: 'BubuApp',
        artwork: [{ src: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
      })
      navigator.mediaSession.setActionHandler('play', () => {
        audioRef.current?.play().then(() => setIsPlaying(true)).catch(() => {})
      })
      navigator.mediaSession.setActionHandler('pause', () => {
        audioRef.current?.pause()
        setIsPlaying(false)
      })
      navigator.mediaSession.setActionHandler('stop', () => stopPlayback())
      navigator.mediaSession.setActionHandler('previoustrack', () => playPrev())
      navigator.mediaSession.setActionHandler('nexttrack', () => playNext())
    } catch {}
  }, [currentTrackIdx, isPlaying, playbackMode])

  // ---- Сессия ----
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setAuthLoading(false)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession)
    })
    return () => listener.subscription.unsubscribe()
  }, [])

  // ---- Загрузка данных ----
  useEffect(() => {
    if (!session?.user) return
    loadAllData(session.user.id)
  }, [session?.user?.id])

  const loadAllData = async (userId) => {
    setDataLoading(true)
    const [sRes, cRes, oRes, tRes, jRes] = await Promise.all([
      supabase.from('user_settings').select('*').eq('user_id', userId).maybeSingle(),
      supabase.from('cycles').select('*').eq('user_id', userId).order('start_date', { ascending: false }),
      supabase.from('work_overrides').select('*').eq('user_id', userId),
      supabase.from('tasks').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
      supabase.from('journal_entries').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    ])

    if (sRes.data) {
      setSettings(sRes.data)
      if (sRes.data.pin_enabled && sRes.data.pin_hash) {
        setIsLocked(true)
      }
    } else {
      const def = {
        user_id: userId,
        display_name: 'Bubu 💜',
        rotation_start_date: todayStr,
        shift_hours: 11,
        pin_enabled: false,
        pin_hash: '',
      }
      await supabase.from('user_settings').upsert(def)
      setSettings(def)
    }

    setCycles(cRes.data || [])
    const ovMap = {}
    ;(oRes.data || []).forEach((row) => {
      ovMap[row.work_date] = row
    })
    setOverrides(ovMap)
    setTasks(tRes.data || [])

    if (!jRes.error) {
      setJournalCloudReady(true)
      const cloudJournal = jRes.data || []
      if (cloudJournal.length > 0) {
        setJournal(cloudJournal)
        writeLocalJournal(cloudJournal)
      } else {
        let localDrafts = []
        try {
          localDrafts = JSON.parse(localStorage.getItem(JOURNAL_STORAGE_KEY) || '[]')
        } catch {}
        if (Array.isArray(localDrafts) && localDrafts.length > 0) {
          const rows = localDrafts.map((n) => ({
            user_id: userId,
            category: JOURNAL_CATEGORIES.some((c) => c.id === n.category && c.id !== 'all')
              ? n.category
              : 'thought',
            title: n.title || '',
            body: n.body || '',
            created_at: n.created_at || new Date().toISOString(),
            updated_at: n.updated_at || new Date().toISOString(),
          }))
          const { data: inserted, error: insErr } = await supabase
            .from('journal_entries')
            .insert(rows)
            .select()
          if (!insErr && inserted?.length) {
            setJournal(inserted)
            writeLocalJournal(inserted)
          } else {
            setJournal(localDrafts)
          }
        } else {
          setJournal([])
          writeLocalJournal([])
        }
      }
    } else {
      setJournalCloudReady(false)
    }

    setDataLoading(false)
  }

  // ---- Авторизация ----
  const handleAuth = async (e) => {
    e.preventDefault()
    setAuthError('')
    setAuthMsg('')
    if (isSignUp) {
      const { error } = await supabase.auth.signUp({ email, password })
      if (error) setAuthError(error.message)
      else setAuthMsg('Аккаунт создан! Если включено подтверждение почты — проверьте письмо.')
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) setAuthError('Неверная почта или пароль.')
    }
  }

  const handleLogout = async () => {
    stopPlayback()
    await supabase.auth.signOut()
    setSession(null)
    setIsLocked(false)
  }

  // ---- PIN-код ----
  const simpleHash = (str) => btoa(`aray_${str}_pin`)
  const handlePinPress = (digit) => {
    if (pinInput.length >= 4) return
    const next = pinInput + digit
    setPinInput(next)
    setPinError('')
    if (next.length === 4) {
      if (simpleHash(next) === settings.pin_hash) {
        setIsLocked(false)
        setPinInput('')
      } else {
        setPinError('Неверный код')
        setTimeout(() => setPinInput(''), 350)
      }
    }
  }

  const handlePinToggle = async () => {
    if (settings.pin_enabled) {
      await saveSettings({ pin_enabled: false, pin_hash: '' })
    } else {
      setNewPinValue('')
      setPinSetupError('')
      setShowPinModal(true)
    }
  }

  const handleSaveNewPin = async (e) => {
    e.preventDefault()
    const clean = newPinValue.trim()
    if (!/^\d{4}$/.test(clean)) {
      setPinSetupError('Введите ровно 4 цифры')
      return
    }
    await saveSettings({ pin_enabled: true, pin_hash: simpleHash(clean) })
    setShowPinModal(false)
    setNewPinValue('')
    setPinSetupError('')
  }

  // ---- Вахта 21/21 ----
  const getWorkStatus = (dateStr) => {
    if (overrides[dateStr]) {
      return {
        isWork: overrides[dateStr].status === 'work',
        hours: overrides[dateStr].hours ?? settings.shift_hours,
        manual: true,
      }
    }
    const start = settings.rotation_start_date || todayStr
    const diff = diffDays(start, dateStr)
    const mod = ((diff % 42) + 42) % 42
    return {
      isWork: mod < 21,
      dayInBlock: mod < 21 ? mod + 1 : mod - 20,
      hours: settings.shift_hours,
      manual: false,
    }
  }

  // ---- Цикл ----
  const avgCycleLen = useMemo(() => {
    if (cycles.length < 2) return 28
    const diffs = []
    for (let i = 0; i < cycles.length - 1; i++) {
      const d = diffDays(cycles[i + 1].start_date, cycles[i].start_date)
      if (d >= 18 && d <= 45) diffs.push(d)
    }
    if (!diffs.length) return 28
    return Math.round(diffs.reduce((a, b) => a + b, 0) / diffs.length)
  }, [cycles])

  const activeCycle = cycles.find((c) => !c.end_date)
  const latestCycle = cycles[0]
  const nextCycleEstimate = latestCycle
    ? addDays(latestCycle.start_date, avgCycleLen)
    : null

  const isCycleFact = (dateStr) =>
    cycles.some((c) => {
      if (c.end_date) return dateStr >= c.start_date && dateStr <= c.end_date
      return dateStr >= c.start_date && dateStr <= todayStr
    })

  const isCycleForecast = (dateStr) => {
    if (!nextCycleEstimate) return false
    const endEst = addDays(nextCycleEstimate, 4)
    return dateStr >= nextCycleEstimate && dateStr <= endEst
  }

  const toggleCycle = async () => {
    const userId = session.user.id
    if (activeCycle) {
      const { data, error } = await supabase
        .from('cycles')
        .update({ end_date: todayStr })
        .eq('id', activeCycle.id)
        .select()
        .single()
      if (error) return alert('Ошибка завершения цикла: ' + error.message)
      if (data) setCycles((prev) => prev.map((c) => (c.id === data.id ? data : c)))
    } else {
      const { data, error } = await supabase
        .from('cycles')
        .insert({ user_id: userId, start_date: todayStr })
        .select()
        .single()
      if (error) return alert('Ошибка старта цикла: ' + error.message)
      if (data) setCycles((prev) => [data, ...prev].sort((a, b) => (a.start_date < b.start_date ? 1 : -1)))
    }
  }

  const openNewCycleModal = () => {
    setEditingCycle(null)
    setCycleForm({ start_date: todayStr, end_date: '' })
    setShowCycleModal(true)
  }

  const openEditCycleModal = (cycle) => {
    setEditingCycle(cycle)
    setCycleForm({
      start_date: cycle.start_date || todayStr,
      end_date: cycle.end_date || '',
    })
    setShowCycleModal(true)
  }

  const saveCycleForm = async (e) => {
    e.preventDefault()
    if (!cycleForm.start_date) return
    if (cycleForm.end_date && cycleForm.end_date < cycleForm.start_date) {
      return alert('Дата окончания не может быть раньше даты начала.')
    }
    const payload = {
      start_date: cycleForm.start_date,
      end_date: cycleForm.end_date || null,
    }

    if (editingCycle) {
      const { data, error } = await supabase
        .from('cycles')
        .update(payload)
        .eq('id', editingCycle.id)
        .select()
        .single()
      if (error) return alert('Ошибка сохранения цикла: ' + error.message)
      setCycles((prev) =>
        prev.map((c) => (c.id === editingCycle.id ? data : c)).sort((a, b) => (a.start_date < b.start_date ? 1 : -1))
      )
    } else {
      const { data, error } = await supabase
        .from('cycles')
        .insert({ ...payload, user_id: session.user.id })
        .select()
        .single()
      if (error) return alert('Ошибка добавления цикла: ' + error.message)
      setCycles((prev) => [data, ...prev].sort((a, b) => (a.start_date < b.start_date ? 1 : -1)))
    }
    setShowCycleModal(false)
    setEditingCycle(null)
  }

  const deleteCycle = async (cycleId) => {
    if (!confirm('Удалить эту запись цикла?')) return
    const { error } = await supabase.from('cycles').delete().eq('id', cycleId)
    if (error) return alert('Ошибка удаления цикла: ' + error.message)
    setCycles((prev) => prev.filter((c) => c.id !== cycleId))
    if (editingCycle?.id === cycleId) {
      setShowCycleModal(false)
      setEditingCycle(null)
    }
  }

  // ---- Переопределение смены ----
  const toggleDayOverride = async (dateStr, newStatus) => {
    const userId = session.user.id
    const row = {
      user_id: userId,
      work_date: dateStr,
      status: newStatus,
      hours: newStatus === 'work' ? settings.shift_hours : 0,
    }
    const { data, error } = await supabase
      .from('work_overrides')
      .upsert(row, { onConflict: 'user_id,work_date' })
      .select()
      .single()
    if (error) return alert('Ошибка обновления дня: ' + error.message)
    if (data) setOverrides((prev) => ({ ...prev, [dateStr]: data }))
  }

  const resetDayOverride = async (dateStr) => {
    const { error } = await supabase
      .from('work_overrides')
      .delete()
      .eq('user_id', session.user.id)
      .eq('work_date', dateStr)
    if (error) return alert('Ошибка сброса дня: ' + error.message)
    setOverrides((prev) => {
      const copy = { ...prev }
      delete copy[dateStr]
      return copy
    })
  }

  // ---- Задачи ----
  const addTask = async (e) => {
    e.preventDefault()
    if (!newTaskTitle.trim()) return
    const { data, error } = await supabase
      .from('tasks')
      .insert({
        user_id: session.user.id,
        title: newTaskTitle.trim(),
        due_date: newTaskDate || null,
        due_time: newTaskTime || null,
        is_deadline: newTaskDeadline,
        status: 'todo',
      })
      .select()
      .single()
    if (error) return alert('Ошибка добавления задачи: ' + error.message)
    if (data) setTasks((prev) => [data, ...prev])
    setNewTaskTitle('')
    setNewTaskTime('')
    setNewTaskDeadline(false)
    setShowAddModal(false)
  }

  const openEditTask = (task) => {
    setEditingTask({
      id: task.id,
      title: task.title || '',
      due_date: task.due_date || '',
      due_time: task.due_time ? task.due_time.slice(0, 5) : '',
      is_deadline: !!task.is_deadline,
      status: task.status || 'todo',
    })
  }

  const saveEditedTask = async (e) => {
    e.preventDefault()
    if (!editingTask || !editingTask.title.trim()) return
    const isDone = editingTask.status === 'done'
    const patch = {
      title: editingTask.title.trim(),
      due_date: editingTask.due_date || null,
      due_time: editingTask.due_time || null,
      is_deadline: !!editingTask.is_deadline,
      status: editingTask.status,
      completed_at: isDone ? new Date().toISOString() : null,
    }
    const { data, error } = await supabase
      .from('tasks')
      .update(patch)
      .eq('id', editingTask.id)
      .select()
      .single()
    if (error) return alert('Ошибка сохранения задачи: ' + error.message)
    if (data) setTasks((prev) => prev.map((t) => (t.id === data.id ? data : t)))
    setEditingTask(null)
  }

  const toggleTaskDone = async (task) => {
    const nextStatus = task.status === 'done' ? 'todo' : 'done'
    const { data, error } = await supabase
      .from('tasks')
      .update({
        status: nextStatus,
        completed_at: nextStatus === 'done' ? new Date().toISOString() : null,
      })
      .eq('id', task.id)
      .select()
      .single()
    if (error) return alert('Ошибка статуса задачи: ' + error.message)
    if (data) setTasks((prev) => prev.map((t) => (t.id === data.id ? data : t)))
  }

  const postponeTask = async (task) => {
    const nextDate = addDays(task.due_date || todayStr, 1)
    const { data, error } = await supabase
      .from('tasks')
      .update({
        due_date: nextDate,
        postponed_count: (task.postponed_count || 0) + 1,
      })
      .eq('id', task.id)
      .select()
      .single()
    if (error) return alert('Ошибка переноса задачи: ' + error.message)
    if (data) setTasks((prev) => prev.map((t) => (t.id === data.id ? data : t)))
  }

  const deleteTask = async (taskId) => {
    if (!confirm('Удалить эту задачу?')) return
    const { error } = await supabase.from('tasks').delete().eq('id', taskId)
    if (error) return alert('Ошибка удаления задачи: ' + error.message)
    setTasks((prev) => prev.filter((t) => t.id !== taskId))
    if (editingTask?.id === taskId) setEditingTask(null)
  }

  // ---- Дневник ----
  const openNewNoteModal = () => {
    setEditingNote(null)
    setNoteForm({
      category: journalFilter === 'all' ? 'wish' : journalFilter,
      title: '',
      body: '',
    })
    setShowJournalModal(true)
  }

  const openEditNoteModal = (note) => {
    setEditingNote(note)
    setNoteForm({
      category: note.category || 'thought',
      title: note.title || '',
      body: note.body || '',
    })
    setShowJournalModal(true)
  }

  const saveNoteForm = async (e) => {
    e.preventDefault()
    if (!noteForm.title.trim() && !noteForm.body.trim()) return
    const now = new Date().toISOString()
    const payload = {
      category: noteForm.category || 'thought',
      title: noteForm.title.trim(),
      body: noteForm.body.trim(),
      updated_at: now,
    }

    if (journalCloudReady && session?.user?.id) {
      if (editingNote) {
        const { data, error } = await supabase
          .from('journal_entries')
          .update(payload)
          .eq('id', editingNote.id)
          .select()
          .single()
        if (error) return alert('Ошибка сохранения записи: ' + error.message)
        setJournal((prev) => {
          const next = prev.map((n) => (n.id === editingNote.id ? data : n))
          writeLocalJournal(next)
          return next
        })
      } else {
        const { data, error } = await supabase
          .from('journal_entries')
          .insert({ ...payload, user_id: session.user.id, created_at: now })
          .select()
          .single()
        if (error) return alert('Ошибка добавления записи: ' + error.message)
        setJournal((prev) => {
          const next = [data, ...prev]
          writeLocalJournal(next)
          return next
        })
      }
    } else {
      if (editingNote) {
        setJournal((prev) => {
          const next = prev.map((n) => (n.id === editingNote.id ? { ...n, ...payload } : n))
          writeLocalJournal(next)
          return next
        })
      } else {
        const localRow = {
          id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
          ...payload,
          created_at: now,
        }
        setJournal((prev) => {
          const next = [localRow, ...prev]
          writeLocalJournal(next)
          return next
        })
      }
    }

    setShowJournalModal(false)
    setEditingNote(null)
  }

  const deleteNote = async (noteId) => {
    if (!confirm('Удалить эту запись?')) return
    if (journalCloudReady && session?.user?.id) {
      const { error } = await supabase.from('journal_entries').delete().eq('id', noteId)
      if (error) return alert('Ошибка удаления записи: ' + error.message)
    }
    setJournal((prev) => {
      const next = prev.filter((n) => n.id !== noteId)
      writeLocalJournal(next)
      return next
    })
    if (editingNote?.id === noteId) {
      setShowJournalModal(false)
      setEditingNote(null)
    }
  }

  const convertNoteToTask = (note, asDeadline = false) => {
    setNewTaskTitle(note.title?.trim() || note.body?.trim().slice(0, 80) || '')
    setNewTaskDate(todayStr)
    setNewTaskTime('')
    setNewTaskDeadline(asDeadline)
    setShowAddModal(true)
  }

  // ---- Настройки ----
  const saveSettings = async (patch) => {
    const next = { ...settings, ...patch, user_id: session.user.id }
    setSettings(next)
    const { error } = await supabase.from('user_settings').upsert(next)
    if (error) alert('Ошибка сохранения настроек: ' + error.message)
  }

  // ---- Экспорт ----
  const exportJSON = () => {
    const payload = {
      exported_at: new Date().toISOString(),
      settings,
      cycles,
      overrides,
      tasks,
      journal,
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `bubu-backup-${todayStr}.json`
    a.click()
  }

  const exportICS = () => {
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Aray Assistant//RU']
    tasks
      .filter((t) => t.due_date && t.status !== 'done')
      .forEach((t) => {
        const dt = t.due_date.replaceAll('-', '')
        lines.push('BEGIN:VEVENT')
        lines.push(`UID:${t.id}@aray-app`)
        lines.push(`DTSTART;VALUE=DATE:${dt}`)
        lines.push(`SUMMARY:${t.is_deadline ? '[Дедлайн] ' : ''}${t.title}`)
        lines.push('END:VEVENT')
      })
    lines.push('END:VCALENDAR')
    const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `aray-calendar-${todayStr}.ics`
    a.click()
  }

  // ---- Сводка ----
  const monthHours = useMemo(() => {
    const now = new Date()
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
    let total = 0
    for (let d = 1; d <= daysInMonth; d++) {
      const s = toISO(new Date(now.getFullYear(), now.getMonth(), d))
      const ws = getWorkStatus(s)
      if (ws.isWork) total += Number(ws.hours || 0)
    }
    return total
  }, [settings, overrides])

  const todayWork = getWorkStatus(todayStr)
  const todayTasks = tasks.filter((t) => t.due_date === todayStr)
  const doneCount = tasks.filter((t) => t.status === 'done').length
  const overdueCount = tasks.filter((t) => t.status !== 'done' && t.due_date && t.due_date < todayStr).length
  const greetingParts = getTimeGreetingParts(settings.display_name)

  if (authLoading) {
    return (
      <div className={`min-h-screen flex items-center justify-center font-medium ${ui.appBg}`}>
        <span className={ui.accentText}>Загрузка…</span>
      </div>
    )
  }

  if (!session) {
    return (
      <div className={`min-h-screen flex flex-col items-center justify-center px-6 ${ui.appBg}`}>
        <div className="w-full max-w-sm flex flex-col items-center">
          <BubuPerchMascot isDark={isDark} />

          <div className={`w-full rounded-3xl pt-8 px-7 pb-7 shadow-xl border ${ui.cardPurple}`}>
            <div className="flex items-center justify-between mb-3">
              <div className="w-10 h-10 rounded-2xl bg-purple-600 text-white flex items-center justify-center">
                <Sparkles className="w-5 h-5" />
              </div>
              <span className={`text-xs font-medium ${ui.muted}`}>BubuApp</span>
            </div>

            <h1 className="text-2xl font-bold">Привет, Bubu 💜</h1>
            <p className={`text-sm mt-1 mb-5 ${ui.mutedSoft}`}>
              {isSignUp ? 'Создайте личный аккаунт' : 'Войдите, чтобы открыть календарь и задачи'}
            </p>

            <form onSubmit={handleAuth} className="space-y-3">
              <input
                type="email"
                required
                placeholder="Почта (email)"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={`w-full rounded-2xl border px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400 ${ui.input}`}
              />
              <input
                type="password"
                required
                minLength={6}
                placeholder="Пароль"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={`w-full rounded-2xl border px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400 ${ui.input}`}
              />
              {authError && <p className="text-xs text-rose-500">{authError}</p>}
              {authMsg && <p className="text-xs text-emerald-500">{authMsg}</p>}
              <button
                type="submit"
                className="w-full rounded-2xl bg-purple-600 hover:bg-purple-700 text-white font-semibold py-3.5 text-sm transition"
              >
                {isSignUp ? 'Создать аккаунт' : 'Войти'}
              </button>
            </form>

            <button
              onClick={() => {
                setIsSignUp(!isSignUp)
                setAuthError('')
                setAuthMsg('')
              }}
              className={`w-full text-center text-xs font-medium mt-4 ${ui.accentText}`}
            >
              {isSignUp ? 'Уже есть аккаунт? Войти' : 'Первый раз? Создать аккаунт'}
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (isLocked) {
    return (
      <div className={`min-h-screen flex flex-col items-center justify-center px-6 ${ui.appBg}`}>
        <div className="relative mb-4">
          <img
            src="/avatar-bubu.png"
            alt="Bubu"
            className="w-20 h-20 rounded-3xl object-cover border border-purple-300/40 bubu-float"
          />
          <span className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-purple-600 text-white flex items-center justify-center shadow">
            <Lock className="w-3.5 h-3.5" />
          </span>
        </div>
        <h2 className="text-xl font-bold">Привет, {settings.display_name}</h2>
        <p className={`text-sm mt-1 mb-6 ${ui.mutedSoft}`}>Введите 4-значный PIN-код</p>
        <div className="flex gap-3 mb-2">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className={`w-3.5 h-3.5 rounded-full transition ${
                pinInput.length > i
                  ? 'bg-purple-500 scale-110'
                  : isDark
                  ? 'bg-[#3b2d52]'
                  : 'bg-purple-200'
              }`}
            />
          ))}
        </div>
        {pinError && <p className="text-xs text-rose-500 mb-3">{pinError}</p>}
        <div className="grid grid-cols-3 gap-3 mt-4 w-64">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((k, idx) =>
            k === '' ? (
              <div key={idx} />
            ) : (
              <button
                key={idx}
                onClick={() => (k === '⌫' ? setPinInput((p) => p.slice(0, -1)) : handlePinPress(k))}
                className={`h-16 rounded-2xl border text-xl font-semibold active:opacity-80 ${ui.cardPurple}`}
              >
                {k}
              </button>
            )
          )}
        </div>
      </div>
    )
  }

  // ---- Календарь ----
  const year = calMonth.getFullYear()
  const month = calMonth.getMonth()
  const firstDay = new Date(year, month, 1)
  const startOffset = (firstDay.getDay() + 6) % 7
  const daysCount = new Date(year, month + 1, 0).getDate()
  const calCells = []
  for (let i = 0; i < startOffset; i++) calCells.push(null)
  for (let d = 1; d <= daysCount; d++) calCells.push(toISO(new Date(year, month, d)))

  // ---- Фильтры задач ----
  const filteredTasks = tasks.filter((t) => {
    if (taskFilter === 'today') return t.status !== 'done' && t.due_date === todayStr
    if (taskFilter === 'deadlines') return t.status !== 'done' && t.is_deadline
    if (taskFilter === 'done') return t.status === 'done'
    return t.status !== 'done'
  })

  const filteredJournal = journal.filter(
    (n) => journalFilter === 'all' || n.category === journalFilter
  )

  const showMiniPlayer = (isPlaying || remainingSec > 0) && tab !== 'relax'

  return (
    <div className={`min-h-screen ${showMiniPlayer ? 'pb-40' : 'pb-24'} max-w-md mx-auto relative transition-colors ${ui.appBg}`}>
      <audio
        ref={audioRef}
        playsInline
        preload="metadata"
        onEnded={handleTrackEnded}
        onPause={() => setIsPlaying(false)}
        onPlay={() => setIsPlaying(true)}
      />

      {/* Шапка */}
      <header className="px-5 pt-6 pb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="relative shrink-0">
            <img
              src="/avatar-bubu.png"
              alt="Bubu"
              onError={(e) => {
                e.currentTarget.style.display = 'none'
              }}
              className={`w-16 h-16 rounded-2xl object-cover border border-purple-300/40 active:scale-95 transition-transform ${
                isPlaying ? 'bubu-listening' : 'bubu-float'
              }`}
            />
            <span
              className={`pointer-events-none absolute -bottom-1 -right-1 w-5 h-5 rounded-full flex items-center justify-center shadow ${
                isDark ? 'bg-[#1c1724] text-rose-400 border border-[#3b2d52]' : 'bg-white text-rose-500 border border-purple-100'
              } bubu-heart-glow`}
            >
              <Heart className="w-3 h-3 fill-current" />
            </span>
          </div>
          <div className="min-w-0">
            <p className={`text-[11px] font-medium ${ui.accentText}`}>Личный помощник</p>
            <h1 className={`text-lg font-bold tracking-tight leading-tight truncate ${isDark ? 'text-[#f3eff8]' : 'text-stone-900'}`}>
              {greetingParts.title}
            </h1>
            <p className={`text-xs mt-0.5 ${ui.mutedSoft}`}>
              {greetingParts.subtitle}
            </p>
          </div>
        </div>
        {dataLoading && <span className={`text-xs shrink-0 ${ui.muted}`}>Обновление…</span>}
      </header>

      <main className="px-4 space-y-4">
        {/* СЕГОДНЯ */}
        {tab === 'today' && (
          <>
            <div className="bg-gradient-to-br from-purple-600 to-violet-500 text-white rounded-3xl p-5 shadow-sm">
              <p className="text-xs uppercase tracking-wider text-purple-100">График 21/21</p>
              <h2 className="text-xl font-bold mt-1">
                {todayWork.isWork
                  ? `Вахта${todayWork.dayInBlock ? ` · день ${todayWork.dayInBlock} из 21` : ''}`
                  : `Выходной${todayWork.dayInBlock ? ` · день ${todayWork.dayInBlock} из 21` : ''}`}
              </h2>
              <p className="text-xs text-purple-100 mt-1">
                {todayWork.isWork ? `Смена: ${todayWork.hours} ч.` : 'Можно отдохнуть и восстановить силы'}
              </p>
            </div>

            <div className={`rounded-3xl p-5 border shadow-sm flex items-center justify-between gap-3 ${ui.cardPurple}`}>
              <div>
                <div className={`flex items-center gap-1.5 text-xs font-semibold ${ui.accentText}`}>
                  <Droplets className="w-4 h-4" />
                  <span>Цикл</span>
                </div>
                <p className="text-sm font-semibold mt-1">
                  {activeCycle
                    ? `Идёт с ${activeCycle.start_date}`
                    : nextCycleEstimate
                    ? `Примерно следующий: ${nextCycleEstimate}`
                    : 'Пока нет записей'}
                </p>
                <p className={`text-[11px] mt-0.5 ${ui.muted}`}>
                  Ср. длина: {avgCycleLen} дн. · прогноз примерный, не для контрацепции
                </p>
              </div>
              <div className="flex flex-col gap-1.5 shrink-0">
                <button
                  onClick={toggleCycle}
                  className={`px-4 py-2.5 rounded-2xl text-xs font-semibold transition ${
                    activeCycle
                      ? isDark
                        ? 'bg-purple-900/70 text-purple-100'
                        : 'bg-purple-100 text-purple-800'
                      : 'bg-purple-600 text-white'
                  }`}
                >
                  {activeCycle ? 'Завершить' : 'Начался'}
                </button>
                {latestCycle && (
                  <button
                    onClick={() => openEditCycleModal(latestCycle)}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-medium flex items-center justify-center gap-1 ${ui.subtle}`}
                  >
                    <Pencil className="w-3 h-3" /> Изменить
                  </button>
                )}
              </div>
            </div>

            <div className={`rounded-3xl p-5 border shadow-sm ${ui.card}`}>
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-semibold">Задачи на сегодня</h3>
                <span className={`text-xs ${ui.muted}`}>{todayTasks.length}</span>
              </div>
              {todayTasks.length === 0 ? (
                <p className={`text-sm py-2 ${ui.muted}`}>На сегодня задач нет — можно выдохнуть.</p>
              ) : (
                <div className="space-y-2">
                  {todayTasks.map((t) => (
                    <div key={t.id} className={`flex items-center gap-3 p-3 rounded-2xl ${ui.subtle}`}>
                      <button
                        onClick={() => toggleTaskDone(t)}
                        className={`w-5 h-5 rounded-lg border flex items-center justify-center shrink-0 ${
                          t.status === 'done'
                            ? 'bg-purple-600 border-purple-600 text-white'
                            : isDark
                            ? 'border-[#4d3f66] bg-[#1c1724]'
                            : 'border-stone-300 bg-white'
                        }`}
                      >
                        {t.status === 'done' && <Check className="w-3.5 h-3.5" />}
                      </button>
                      <div className="flex-1 min-w-0" onClick={() => openEditTask(t)}>
                        <p className={`text-sm truncate cursor-pointer ${t.status === 'done' ? `line-through ${ui.muted}` : ''}`}>
                          {t.title}
                        </p>
                        {(t.due_time || t.is_deadline) && (
                          <p className={`text-[11px] ${ui.accentText}`}>
                            {t.is_deadline ? 'Дедлайн ' : ''}
                            {t.due_time ? t.due_time.slice(0, 5) : ''}
                          </p>
                        )}
                      </div>
                      <button
                        onClick={() => openEditTask(t)}
                        className={`p-1.5 ${ui.muted} hover:text-purple-500`}
                        title="Редактировать"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {/* КАЛЕНДАРЬ */}
        {tab === 'calendar' && (
          <div className={`rounded-3xl p-4 border shadow-sm ${ui.cardPurple}`}>
            <div className="flex items-center justify-between mb-4">
              <button
                onClick={() => setCalMonth(new Date(year, month - 1, 1))}
                className={`p-2 rounded-xl ${isDark ? 'hover:bg-[#262030]' : 'hover:bg-purple-50'}`}
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <h2 className="font-bold">
                {MONTHS_RU[month]} {year}
              </h2>
              <button
                onClick={() => setCalMonth(new Date(year, month + 1, 1))}
                className={`p-2 rounded-xl ${isDark ? 'hover:bg-[#262030]' : 'hover:bg-purple-50'}`}
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>

            <div className={`grid grid-cols-7 gap-1 text-center text-[11px] mb-2 ${ui.muted}`}>
              {WEEKDAYS_RU.map((w) => (
                <div key={w}>{w}</div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {calCells.map((dateStr, idx) => {
                if (!dateStr) return <div key={idx} />
                const ws = getWorkStatus(dateStr)
                const fact = isCycleFact(dateStr)
                const est = !fact && isCycleForecast(dateStr)
                const hasTask = tasks.some((t) => t.due_date === dateStr && t.status !== 'done')
                const isToday = dateStr === todayStr
                return (
                  <button
                    key={dateStr}
                    onClick={() => setSelectedDay(dateStr)}
                    className={`h-11 rounded-2xl flex flex-col items-center justify-center relative text-sm transition ${
                      ws.isWork
                        ? isDark
                          ? 'bg-purple-900/45 text-purple-100'
                          : 'bg-purple-100/70 text-purple-900'
                        : isDark
                        ? 'bg-[#262030] text-[#b9afc9]'
                        : 'bg-stone-50 text-stone-600'
                    } ${isToday ? 'ring-2 ring-purple-500 font-bold' : ''} ${
                      est ? 'border border-dashed border-fuchsia-400' : ''
                    }`}
                  >
                    <span>{Number(dateStr.slice(8))}</span>
                    <div className="flex items-center gap-1 mt-0.5">
                      {fact && <span className="w-1.5 h-1.5 rounded-full bg-fuchsia-500" />}
                      {hasTask && <span className="w-1.5 h-1.5 rounded-full bg-purple-400" />}
                      {ws.manual && <span className="w-1 h-1 rounded-full bg-amber-400" />}
                    </div>
                  </button>
                )
              })}
            </div>

            <div className={`flex flex-wrap gap-3 mt-4 text-[11px] ${ui.mutedSoft}`}>
              <span className="flex items-center gap-1">
                <i className={`w-2.5 h-2.5 rounded inline-block ${isDark ? 'bg-purple-900/70' : 'bg-purple-100'}`} /> Вахта
              </span>
              <span className="flex items-center gap-1">
                <i className="w-2 h-2 rounded-full bg-fuchsia-500 inline-block" /> Цикл
              </span>
              <span className="flex items-center gap-1">
                <i className="w-2.5 h-2.5 rounded border border-dashed border-fuchsia-400 inline-block" /> Прогноз
              </span>
              <span className="flex items-center gap-1">
                <i className="w-2 h-2 rounded-full bg-amber-400 inline-block" /> Ручная правка
              </span>
            </div>
          </div>
        )}

        {/* ЗАДАЧИ */}
        {tab === 'tasks' && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {[
                ['today', 'Сегодня'],
                ['all', 'Все'],
                ['deadlines', 'Дедлайны'],
                ['done', 'Готово'],
              ].map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setTaskFilter(id)}
                  className={`px-3.5 py-2 rounded-2xl text-xs font-semibold ${
                    taskFilter === id ? 'bg-purple-600 text-white' : `border ${ui.card}`
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              {filteredTasks.length === 0 ? (
                <div className={`rounded-3xl p-6 text-center text-sm border ${ui.card}`}>
                  <span className={ui.muted}>В этом списке пока пусто</span>
                </div>
              ) : (
                filteredTasks.map((t) => (
                  <div key={t.id} className={`rounded-2xl p-4 border flex items-start gap-3 ${ui.card}`}>
                    <button
                      onClick={() => toggleTaskDone(t)}
                      className={`mt-0.5 w-5 h-5 rounded-lg border flex items-center justify-center shrink-0 ${
                        t.status === 'done'
                          ? 'bg-purple-600 border-purple-600 text-white'
                          : isDark
                          ? 'border-[#4d3f66]'
                          : 'border-stone-300'
                      }`}
                    >
                      {t.status === 'done' && <Check className="w-3.5 h-3.5" />}
                    </button>
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm font-medium ${t.status === 'done' ? `line-through ${ui.muted}` : ''}`}>
                        {t.title}
                      </p>
                      <div className={`flex flex-wrap gap-2 mt-1 text-[11px] ${ui.muted}`}>
                        {t.due_date && (
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3" /> {t.due_date}
                            {t.due_time ? ` · ${t.due_time.slice(0, 5)}` : ''}
                          </span>
                        )}
                        {t.is_deadline && <span className="text-rose-400 font-semibold">Дедлайн</span>}
                        {t.postponed_count > 0 && <span>Перенесено: {t.postponed_count}</span>}
                      </div>
                    </div>
                    <div className="flex gap-1">
                      <button
                        onClick={() => openEditTask(t)}
                        title="Редактировать"
                        className={`p-1.5 ${ui.muted} hover:text-purple-400`}
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      {t.status !== 'done' && (
                        <button
                          onClick={() => postponeTask(t)}
                          title="Перенести на завтра"
                          className={`text-[11px] px-2.5 py-1.5 rounded-xl font-medium ${ui.accentBadge}`}
                        >
                          +1 д.
                        </button>
                      )}
                      <button
                        onClick={() => deleteTask(t.id)}
                        title="Удалить"
                        className={`p-1.5 ${ui.muted} hover:text-rose-400`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ДНЕВНИК */}
        {tab === 'journal' && (
          <div className="space-y-3">
            <div className={`rounded-3xl p-3 border ${ui.cardPurple}`}>
              <div className="grid grid-cols-3 gap-2">
                {JOURNAL_CATEGORIES.map(({ id, label }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setJournalFilter(id)}
                    className={`w-full px-2 py-2 rounded-xl text-[11px] sm:text-xs font-semibold truncate text-center transition ${
                      journalFilter === id
                        ? 'bg-purple-600 text-white shadow-sm'
                        : `${ui.subtle} hover:opacity-90`
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              {filteredJournal.length === 0 ? (
                <div className={`rounded-3xl p-6 text-center text-sm border ${ui.card}`}>
                  <span className={ui.muted}>Записей пока нет — нажмите «+», чтобы добавить</span>
                </div>
              ) : (
                filteredJournal.map((n) => {
                  const catLabel =
                    JOURNAL_CATEGORIES.find((c) => c.id === n.category)?.label || 'Заметка'
                  return (
                    <div key={n.id} className={`rounded-2xl p-4 border space-y-2 ${ui.card}`}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className={`inline-block px-2 py-0.5 rounded-lg text-[10px] font-semibold mb-1 ${ui.accentBadge}`}>
                            {catLabel}
                          </span>
                          {n.title && <p className="text-sm font-semibold">{n.title}</p>}
                          {n.body && (
                            <p className={`text-xs mt-1 whitespace-pre-wrap ${ui.mutedSoft}`}>
                              {n.body}
                            </p>
                          )}
                        </div>
                        <div className="flex gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditNoteModal(n)}
                            className={`p-1.5 ${ui.muted} hover:text-purple-400`}
                            title="Редактировать"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteNote(n.id)}
                            className={`p-1.5 ${ui.muted} hover:text-rose-400`}
                            title="Удалить"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => convertNoteToTask(n, false)}
                          className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-medium ${ui.subtle}`}
                        >
                          <ArrowRightCircle className="w-3.5 h-3.5" /> В задачи
                        </button>
                        <button
                          type="button"
                          onClick={() => convertNoteToTask(n, true)}
                          className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-medium ${ui.accentBadge}`}
                        >
                          <Clock className="w-3.5 h-3.5" /> В дедлайн
                        </button>
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          </div>
        )}

        {/* РЕЛАКС */}
        {tab === 'relax' && (
          <div className="space-y-4">
            <div
              className={`rounded-3xl p-5 border space-y-4 ${
                isDark
                  ? 'bg-gradient-to-br from-[#2a1f3d] to-[#1d1729] border-[#3d2f57]'
                  : 'bg-gradient-to-br from-violet-100 to-purple-50 border-purple-100'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className={`text-[11px] uppercase tracking-wider font-semibold ${ui.accentText}`}>
                    {currentTrack?.category === 'music' ? 'Музыка' : 'Звуки природы'}
                  </p>
                  <h2 className="font-bold text-lg truncate mt-0.5">{currentTrack?.title}</h2>
                </div>
                {remainingSec > 0 && (
                  <span className="px-3 py-1 rounded-full bg-purple-600 text-white text-xs font-semibold tabular-nums shrink-0">
                    {formatTimer(remainingSec)}
                  </span>
                )}
              </div>

              <div className="flex items-center justify-center gap-4">
                <button
                  type="button"
                  onClick={playPrev}
                  className={`p-3 rounded-2xl ${isDark ? 'bg-[#1c1724] text-purple-200' : 'bg-white text-purple-700'}`}
                  title="Предыдущий"
                >
                  <SkipBack className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={togglePlayPause}
                  className="w-14 h-14 rounded-full bg-purple-600 text-white shadow-md flex items-center justify-center active:scale-95 transition"
                  title={isPlaying ? 'Пауза' : 'Играть'}
                >
                  {isPlaying ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6 ml-0.5" />}
                </button>
                <button
                  type="button"
                  onClick={playNext}
                  className={`p-3 rounded-2xl ${isDark ? 'bg-[#1c1724] text-purple-200' : 'bg-white text-purple-700'}`}
                  title="Следующий"
                >
                  <SkipForward className="w-5 h-5" />
                </button>
                {(isPlaying || remainingSec > 0) && (
                  <button
                    type="button"
                    onClick={stopPlayback}
                    className={`p-3 rounded-2xl ${isDark ? 'bg-[#1c1724] text-rose-300' : 'bg-white text-rose-600'}`}
                    title="Стоп"
                  >
                    <Square className="w-4 h-4 fill-current" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <Volume2 className={`w-4 h-4 ${ui.muted}`} />
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={volume}
                  onChange={(e) => setVolume(Number(e.target.value))}
                  className="w-full accent-purple-500"
                />
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <span className={`text-xs font-medium ${ui.mutedSoft}`}>Таймер сна:</span>
                {[10, 20, 30].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => startSleepTimer(m)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
                      sleepMinutes === m && remainingSec > 0
                        ? 'bg-purple-600 text-white'
                        : isDark
                        ? 'bg-[#1c1724] text-purple-200'
                        : 'bg-white text-purple-700'
                    }`}
                  >
                    {m} мин
                  </button>
                ))}
                {sleepMinutes && remainingSec > 0 && (
                  <span className={`text-[11px] ${ui.muted}`}>
                    {remainingSec <= FADE_OUT_SEC ? 'Затухание…' : `Затухание за ${FADE_OUT_SEC} сек`}
                  </span>
                )}
              </div>
            </div>

            <div className={`rounded-3xl p-4 border space-y-2.5 ${ui.card}`}>
              <p className={`text-xs font-semibold ${ui.mutedSoft}`}>Режим воспроизведения</p>
              <div className="grid grid-cols-2 gap-2">
                {PLAYBACK_MODES.map(({ id, label, Icon }) => {
                  const active = playbackMode === id
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPlaybackMode(id)}
                      className={`flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-2xl text-xs font-semibold transition ${
                        active ? 'bg-purple-600 text-white' : ui.subtle
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{label}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {[
                ['all', 'Все'],
                ['music', 'Музыка'],
                ['nature', 'Звуки природы'],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setRelaxCategory(id)}
                  className={`px-4 py-2 rounded-2xl text-xs font-semibold ${
                    relaxCategory === id ? 'bg-purple-600 text-white' : `border ${ui.card}`
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              {visibleTracks.map((track) => {
                const realIdx = RELAX_TRACKS.findIndex((t) => t.id === track.id)
                const isCurrent = realIdx === currentTrackIdx
                const playingNow = isCurrent && isPlaying
                return (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => playTrackByIndex(realIdx)}
                    className={`w-full rounded-2xl p-3.5 border flex items-center justify-between gap-3 text-left transition ${
                      isCurrent ? 'border-purple-500 shadow-sm' : ''
                    } ${ui.card}`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          playingNow ? 'bg-purple-600 text-white' : ui.accentBadge
                        }`}
                      >
                        {track.category === 'music' ? (
                          <Music className="w-4 h-4" />
                        ) : (
                          <Wind className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{track.title}</p>
                        <p className={`text-[11px] ${ui.muted}`}>
                          {track.category === 'music' ? 'Музыка' : 'Звуки природы'}
                        </p>
                      </div>
                    </div>
                    <div className={`p-2 rounded-xl shrink-0 ${playingNow ? ui.accentBadge : ui.subtle}`}>
                      {playingNow ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* СВОДКА И НАСТРОЙКИ */}
        {tab === 'settings' && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              <div className={`rounded-2xl p-3 border text-center ${ui.cardPurple}`}>
                <p className={`text-[11px] ${ui.muted}`}>Цикл (ср.)</p>
                <p className={`text-lg font-bold ${ui.accentText}`}>{avgCycleLen} дн.</p>
              </div>
              <div className={`rounded-2xl p-3 border text-center ${ui.cardPurple}`}>
                <p className={`text-[11px] ${ui.muted}`}>Часы / мес</p>
                <p className={`text-lg font-bold ${ui.accentText}`}>{monthHours} ч.</p>
              </div>
              <div className={`rounded-2xl p-3 border text-center ${ui.cardPurple}`}>
                <p className={`text-[11px] ${ui.muted}`}>Задачи</p>
                <p className={`text-lg font-bold ${ui.accentText}`}>
                  {doneCount}/{overdueCount}
                </p>
              </div>
            </div>

            <div className={`rounded-3xl p-5 border space-y-3 ${ui.card}`}>
              <h3 className="font-semibold text-sm">Оформление</h3>
              <div className="grid grid-cols-3 gap-2">
                {[
                  ['light', 'Светлая'],
                  ['dark', 'Тёмная'],
                  ['system', 'Авто'],
                ].map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setThemeMode(mode)}
                    className={`py-2.5 rounded-2xl text-xs font-semibold transition ${
                      themeMode === mode ? 'bg-purple-600 text-white' : ui.subtle
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className={`rounded-3xl p-5 border space-y-3 ${ui.card}`}>
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-sm">История цикла</h3>
                <button
                  onClick={openNewCycleModal}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${ui.accentBadge}`}
                >
                  + Запись
                </button>
              </div>
              {cycles.length === 0 ? (
                <p className={`text-xs ${ui.muted}`}>Записей цикла пока нет.</p>
              ) : (
                <div className="space-y-2">
                  {cycles.map((c) => (
                    <div
                      key={c.id}
                      className={`flex items-center justify-between p-3 rounded-2xl text-xs ${ui.subtle}`}
                    >
                      <p className="font-semibold">
                        {c.start_date} — {c.end_date ? c.end_date : 'идёт'}
                      </p>
                      <div className="flex gap-1">
                        <button
                          onClick={() => openEditCycleModal(c)}
                          className={`p-1.5 rounded-lg border ${ui.card}`}
                          title="Изменить"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => deleteCycle(c.id)}
                          className={`p-1.5 rounded-lg border text-rose-400 ${ui.card}`}
                          title="Удалить"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className={`rounded-3xl p-5 border space-y-4 ${ui.card}`}>
              <h3 className="font-semibold text-sm">Профиль и график 21/21</h3>
              <div>
                <label className={`text-xs ${ui.mutedSoft}`}>Имя в приветствии</label>
                <input
                  type="text"
                  value={settings.display_name || ''}
                  onChange={(e) => saveSettings({ display_name: e.target.value })}
                  className={`w-full mt-1 rounded-xl border px-3 py-2 text-sm ${ui.input}`}
                />
              </div>
              <div>
                <label className={`text-xs ${ui.mutedSoft}`}>Дата начала вахты</label>
                <input
                  type="date"
                  value={settings.rotation_start_date || ''}
                  onChange={(e) => saveSettings({ rotation_start_date: e.target.value })}
                  className={`w-full mt-1 rounded-xl border px-3 py-2 text-sm ${ui.input}`}
                />
              </div>
              <div>
                <label className={`text-xs ${ui.mutedSoft}`}>Длительность смены (часов)</label>
                <input
                  type="number"
                  value={settings.shift_hours}
                  onChange={(e) => saveSettings({ shift_hours: Number(e.target.value) })}
                  className={`w-full mt-1 rounded-xl border px-3 py-2 text-sm ${ui.input}`}
                />
              </div>
            </div>

            <div className={`rounded-3xl p-5 border space-y-3 ${ui.card}`}>
              <h3 className="font-semibold text-sm">Защита и резервные копии</h3>
              <button
                type="button"
                onClick={handlePinToggle}
                className={`w-full flex items-center justify-between px-4 py-3.5 rounded-2xl text-sm font-medium ${ui.subtle}`}
              >
                <span className="flex items-center gap-2.5">
                  <Lock className={`w-4 h-4 ${ui.accentText}`} />
                  <span>PIN-код при входе</span>
                </span>
                <span
                  role="switch"
                  aria-checked={!!settings.pin_enabled}
                  className={`w-12 h-7 rounded-full p-1 transition-colors flex items-center ${
                    settings.pin_enabled ? 'bg-purple-600 justify-end' : isDark ? 'bg-[#3c314f] justify-start' : 'bg-stone-300 justify-start'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow-sm block" />
                </span>
              </button>

              <button
                onClick={exportJSON}
                className={`w-full flex items-center gap-2 px-4 py-3 rounded-2xl text-sm font-medium ${ui.subtle}`}
              >
                <Download className="w-4 h-4" /> Экспорт резервной копии (JSON)
              </button>

              <button
                onClick={exportICS}
                className={`w-full flex items-center gap-2 px-4 py-3 rounded-2xl text-sm font-medium ${ui.subtle}`}
              >
                <CalendarIcon className="w-4 h-4" /> Добавить задачи в Календарь iPhone (.ics)
              </button>

              <button
                onClick={handleLogout}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-2xl text-rose-400 text-sm font-medium"
              >
                <LogOut className="w-4 h-4" /> Выйти из аккаунта
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Мини-плеер */}
      {showMiniPlayer && (
        <div className="fixed bottom-[76px] inset-x-0 max-w-md mx-auto px-3 z-30">
          <div className={`rounded-2xl px-3.5 py-2.5 border shadow-lg flex items-center gap-3 backdrop-blur ${ui.cardPurple}`}>
            <button
              type="button"
              onClick={() => setTab('relax')}
              className="flex-1 min-w-0 text-left"
            >
              <p className="text-xs font-semibold truncate">{currentTrack?.title}</p>
              <p className={`text-[10px] ${ui.muted} tabular-nums`}>
                {remainingSec > 0 ? `Таймер: ${formatTimer(remainingSec)}` : 'Нажмите, чтобы открыть плеер'}
              </p>
            </button>
            <button
              type="button"
              onClick={togglePlayPause}
              className="p-2 rounded-xl bg-purple-600 text-white"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={stopPlayback}
              className={`p-2 rounded-xl ${ui.subtle}`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Кнопка + */}
      {(tab === 'today' || tab === 'tasks' || tab === 'calendar' || tab === 'journal') && (
        <button
          onClick={() => {
            if (tab === 'journal') {
              openNewNoteModal()
              return
            }
            setNewTaskDate(selectedDay || todayStr)
            setShowAddModal(true)
          }}
          className={`fixed right-5 w-14 h-14 rounded-full bg-purple-600 text-white shadow-lg flex items-center justify-center active:scale-95 transition ${
            showMiniPlayer ? 'bottom-36' : 'bottom-24'
          }`}
        >
          <Plus className="w-6 h-6" />
        </button>
      )}

      {/* Нижняя навигация */}
      <nav className={`fixed bottom-0 inset-x-0 backdrop-blur border-t max-w-md mx-auto ${ui.nav}`}>
        <div className="grid grid-cols-6 py-2 pb-4">
          {[
            ['today', 'Сегодня', Home],
            ['calendar', 'Календарь', CalendarIcon],
            ['tasks', 'Задачи', CheckSquare],
            ['journal', 'Дневник', BookOpen],
            ['relax', 'Релакс', Wind],
            ['settings', 'Сводка', Settings],
          ].map(([id, label, Icon]) => {
            const active = tab === id
            return (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`flex flex-col items-center gap-1 text-[10px] font-medium ${
                  active ? ui.accentText : ui.muted
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="truncate max-w-full px-0.5">{label}</span>
              </button>
            )
          })}
        </div>
      </nav>

      {/* Модалка установки PIN-кода */}
      {showPinModal && (
        <div
          className="fixed inset-0 bg-black/50 flex items-end justify-center z-50"
          onClick={() => setShowPinModal(false)}
        >
          <form
            onSubmit={handleSaveNewPin}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-t-3xl p-5 space-y-3 ${ui.sheet}`}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold">Установить PIN-код</h3>
              <button type="button" onClick={() => setShowPinModal(false)}>
                <X className={`w-5 h-5 ${ui.muted}`} />
              </button>
            </div>
            <p className={`text-xs ${ui.mutedSoft}`}>Введите 4 цифры для защиты входа в приложение.</p>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              autoFocus
              placeholder="••••"
              value={newPinValue}
              onChange={(e) => {
                setNewPinValue(e.target.value.replace(/\D/g, '').slice(0, 4))
                setPinSetupError('')
              }}
              className={`w-full rounded-2xl border px-4 py-3 text-center text-xl tracking-[0.5em] ${ui.input}`}
            />
            {pinSetupError && <p className="text-xs text-rose-500">{pinSetupError}</p>}
            <button type="submit" className="w-full py-3 rounded-2xl bg-purple-600 text-white font-semibold text-sm">
              Включить PIN-код
            </button>
          </form>
        </div>
      )}

      {/* Шторка дня в календаре */}
      {selectedDay && (
        <div className="fixed inset-0 bg-black/50 flex items-end justify-center z-40" onClick={() => setSelectedDay(null)}>
          <div className={`w-full max-w-md rounded-t-3xl p-5 space-y-3 ${ui.sheet}`} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-lg">{selectedDay}</h3>
              <button onClick={() => setSelectedDay(null)}>
                <X className={`w-5 h-5 ${ui.muted}`} />
              </button>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => toggleDayOverride(selectedDay, 'work')}
                className={`flex-1 py-2.5 rounded-2xl text-xs font-semibold ${
                  getWorkStatus(selectedDay).isWork ? 'bg-purple-600 text-white' : ui.subtle
                }`}
              >
                Поставить вахту
              </button>
              <button
                onClick={() => toggleDayOverride(selectedDay, 'off')}
                className={`flex-1 py-2.5 rounded-2xl text-xs font-semibold ${
                  !getWorkStatus(selectedDay).isWork ? 'bg-purple-600 text-white' : ui.subtle
                }`}
              >
                Поставить выходной
              </button>
            </div>
            {overrides[selectedDay] && (
              <button
                onClick={() => resetDayOverride(selectedDay)}
                className="w-full py-2.5 rounded-2xl bg-amber-500/15 text-amber-300 text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Сбросить к графику 21/21
              </button>
            )}
            <button
              onClick={() => {
                setNewTaskDate(selectedDay)
                setShowAddModal(true)
              }}
              className={`w-full py-3 rounded-2xl text-sm font-semibold ${ui.accentBadge}`}
            >
              + Добавить задачу на этот день
            </button>
          </div>
        </div>
      )}

      {/* Модалка добавления задачи */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 flex items-end justify-center z-50" onClick={() => setShowAddModal(false)}>
          <form
            onSubmit={addTask}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-t-3xl p-5 space-y-3 ${ui.sheet}`}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold">Новая задача</h3>
              <button type="button" onClick={() => setShowAddModal(false)}>
                <X className={`w-5 h-5 ${ui.muted}`} />
              </button>
            </div>
            <input
              autoFocus
              required
              placeholder="Что нужно сделать?"
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              className={`w-full rounded-2xl border px-4 py-3 text-sm ${ui.input}`}
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={newTaskDate}
                onChange={(e) => setNewTaskDate(e.target.value)}
                className={`rounded-2xl border px-3 py-2.5 text-sm ${ui.input}`}
              />
              <input
                type="time"
                value={newTaskTime}
                onChange={(e) => setNewTaskTime(e.target.value)}
                className={`rounded-2xl border px-3 py-2.5 text-sm ${ui.input}`}
              />
            </div>
            <label className={`flex items-center gap-2 text-sm ${ui.mutedSoft}`}>
              <input
                type="checkbox"
                checked={newTaskDeadline}
                onChange={(e) => setNewTaskDeadline(e.target.checked)}
                className="accent-purple-600 w-4 h-4"
              />
              Отметить как дедлайн
            </label>
            <button type="submit" className="w-full py-3 rounded-2xl bg-purple-600 text-white font-semibold text-sm">
              Сохранить
            </button>
          </form>
        </div>
      )}

      {/* Модалка редактирования задачи */}
      {editingTask && (
        <div className="fixed inset-0 bg-black/50 flex items-end justify-center z-50" onClick={() => setEditingTask(null)}>
          <form
            onSubmit={saveEditedTask}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-t-3xl p-5 space-y-3 ${ui.sheet}`}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold">Редактировать задачу</h3>
              <button type="button" onClick={() => setEditingTask(null)}>
                <X className={`w-5 h-5 ${ui.muted}`} />
              </button>
            </div>
            <input
              autoFocus
              required
              value={editingTask.title}
              onChange={(e) => setEditingTask((p) => ({ ...p, title: e.target.value }))}
              className={`w-full rounded-2xl border px-4 py-3 text-sm ${ui.input}`}
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={editingTask.due_date}
                onChange={(e) => setEditingTask((p) => ({ ...p, due_date: e.target.value }))}
                className={`rounded-2xl border px-3 py-2.5 text-sm ${ui.input}`}
              />
              <input
                type="time"
                value={editingTask.due_time}
                onChange={(e) => setEditingTask((p) => ({ ...p, due_time: e.target.value }))}
                className={`rounded-2xl border px-3 py-2.5 text-sm ${ui.input}`}
              />
            </div>
            <div className="flex items-center justify-between gap-3">
              <label className={`flex items-center gap-2 text-sm ${ui.mutedSoft}`}>
                <input
                  type="checkbox"
                  checked={editingTask.is_deadline}
                  onChange={(e) => setEditingTask((p) => ({ ...p, is_deadline: e.target.checked }))}
                  className="accent-purple-600 w-4 h-4"
                />
                Дедлайн
              </label>
              <label className={`flex items-center gap-2 text-sm ${ui.mutedSoft}`}>
                <input
                  type="checkbox"
                  checked={editingTask.status === 'done'}
                  onChange={(e) =>
                    setEditingTask((p) => ({ ...p, status: e.target.checked ? 'done' : 'todo' }))
                  }
                  className="accent-purple-600 w-4 h-4"
                />
                Выполнена
              </label>
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => deleteTask(editingTask.id)}
                className="px-4 py-3 rounded-2xl bg-rose-500/15 text-rose-400 text-sm font-semibold"
              >
                Удалить
              </button>
              <button type="submit" className="flex-1 py-3 rounded-2xl bg-purple-600 text-white font-semibold text-sm">
                Сохранить
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Модалка дневника */}
      {showJournalModal && (
        <div
          className="fixed inset-0 bg-black/50 flex items-end justify-center z-50"
          onClick={() => {
            setShowJournalModal(false)
            setEditingNote(null)
          }}
        >
          <form
            onSubmit={saveNoteForm}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-t-3xl p-5 space-y-3 ${ui.sheet}`}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold">{editingNote ? 'Изменить запись' : 'Новая запись'}</h3>
              <button
                type="button"
                onClick={() => {
                  setShowJournalModal(false)
                  setEditingNote(null)
                }}
              >
                <X className={`w-5 h-5 ${ui.muted}`} />
              </button>
            </div>
            <select
              value={noteForm.category}
              onChange={(e) => setNoteForm((p) => ({ ...p, category: e.target.value }))}
              className={`w-full rounded-2xl border px-3 py-2.5 text-sm ${ui.input}`}
            >
              {JOURNAL_CATEGORIES.filter((c) => c.id !== 'all').map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
            <input
              autoFocus
              placeholder="Заголовок (коротко)"
              value={noteForm.title}
              onChange={(e) => setNoteForm((p) => ({ ...p, title: e.target.value }))}
              className={`w-full rounded-2xl border px-4 py-3 text-sm ${ui.input}`}
            />
            <textarea
              rows={4}
              placeholder="Опиши желание, мечту, мысль, цель или благодарность…"
              value={noteForm.body}
              onChange={(e) => setNoteForm((p) => ({ ...p, body: e.target.value }))}
              className={`w-full rounded-2xl border px-4 py-3 text-sm resize-none ${ui.input}`}
            />
            <div className="flex gap-2 pt-1">
              {editingNote && (
                <button
                  type="button"
                  onClick={() => deleteNote(editingNote.id)}
                  className="px-4 py-3 rounded-2xl bg-rose-500/15 text-rose-400 text-sm font-semibold"
                >
                  Удалить
                </button>
              )}
              <button type="submit" className="flex-1 py-3 rounded-2xl bg-purple-600 text-white font-semibold text-sm">
                Сохранить
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Модалка цикла */}
      {showCycleModal && (
        <div
          className="fixed inset-0 bg-black/50 flex items-end justify-center z-50"
          onClick={() => {
            setShowCycleModal(false)
            setEditingCycle(null)
          }}
        >
          <form
            onSubmit={saveCycleForm}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-t-3xl p-5 space-y-3 ${ui.sheet}`}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold">{editingCycle ? 'Изменить запись цикла' : 'Новая запись цикла'}</h3>
              <button
                type="button"
                onClick={() => {
                  setShowCycleModal(false)
                  setEditingCycle(null)
                }}
              >
                <X className={`w-5 h-5 ${ui.muted}`} />
              </button>
            </div>
            <div>
              <label className={`text-xs ${ui.mutedSoft}`}>Дата начала</label>
              <input
                type="date"
                required
                value={cycleForm.start_date}
                onChange={(e) => setCycleForm((p) => ({ ...p, start_date: e.target.value }))}
                className={`w-full mt-1 rounded-2xl border px-3 py-2.5 text-sm ${ui.input}`}
              />
            </div>
            <div>
              <label className={`text-xs ${ui.mutedSoft}`}>Дата окончания (пусто, если ещё идёт)</label>
              <input
                type="date"
                value={cycleForm.end_date}
                onChange={(e) => setCycleForm((p) => ({ ...p, end_date: e.target.value }))}
                className={`w-full mt-1 rounded-2xl border px-3 py-2.5 text-sm ${ui.input}`}
              />
            </div>
            <div className="flex gap-2 pt-1">
              {editingCycle && (
                <button
                  type="button"
                  onClick={() => deleteCycle(editingCycle.id)}
                  className="px-4 py-3 rounded-2xl bg-rose-500/15 text-rose-400 text-sm font-semibold"
                >
                  Удалить
                </button>
              )}
              <button type="submit" className="flex-1 py-3 rounded-2xl bg-purple-600 text-white font-semibold text-sm">
                Сохранить
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}