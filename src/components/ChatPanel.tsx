import { useNativeOnline } from '../lib/nativeOnline'
import { NATIVE_RESUME_EVENT } from '../lib/nativeLifecycle'
import { FormEvent, KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { MessageCircle, RefreshCw, Send, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { ChatMessage, Profile } from '../types'
import { Avatar } from './Avatar'

interface ChatPanelProps {
  profiles: Profile[]
  currentUserId: string
  onClose: () => void
}

function latestMessages(rows: ChatMessage[]): ChatMessage[] {
  return [...new Map(rows.map((row) => [row.id, row])).values()]
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id.localeCompare(b.id))
    .slice(-100)
}

function formatTime(value: string): string {
  return new Intl.DateTimeFormat('pl-PL', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

export function ChatPanel({ profiles, currentUserId, onClose }: ChatPanelProps) {
  const online = useNativeOnline()
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const bottomRef = useRef<HTMLDivElement | null>(null)
  const profileById = useMemo(() => new Map(profiles.map((profile) => [profile.id, profile])), [profiles])

  // Keep only arrivals since the latest request started, so a refresh can still remove old messages.
  const duringLoad = useRef<ChatMessage[] | null>(null)
  const deletedDuringSend = useRef<Set<string> | null>(null)

  const receive = useCallback((incoming: ChatMessage) => {
    duringLoad.current?.push(incoming)
    setMessages((current) => current.some((item) => item.id === incoming.id)
      ? current
      : latestMessages([...current, incoming]))
  }, [])

  const loadMessages = useCallback(async () => {
    const arrivals: ChatMessage[] = []
    duringLoad.current = arrivals
    setLoading(true)
    setError(null)
    try {
      const { data, error: queryError } = await supabase
        .from('chat_messages')
        .select('*')
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(100)

      if (queryError) throw queryError
      if (duringLoad.current === arrivals) {
        setMessages(latestMessages([...(data || []), ...arrivals]))
      }
    } catch {
      if (duringLoad.current === arrivals) setError('Nie udało się pobrać wiadomości czatu.')
    } finally {
      if (duringLoad.current === arrivals) {
        duringLoad.current = null
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => { void loadMessages() }, [loadMessages])
  useEffect(() => {
    const refresh = () => void loadMessages()
    window.addEventListener(NATIVE_RESUME_EVENT, refresh)
    return () => window.removeEventListener(NATIVE_RESUME_EVENT, refresh)
  }, [loadMessages])


  useEffect(() => {
    const channel = supabase
      .channel('meeting-chat-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_messages' }, (payload) => {
        if (payload.eventType === 'INSERT') {
          receive(payload.new as ChatMessage)
          return
        }
        if (payload.eventType === 'DELETE') {
          const id = payload.old.id
          deletedDuringSend.current?.add(id)
          setMessages((current) => current.filter((item) => item.id !== id))
        }

        void loadMessages()
      })
      .subscribe()

    return () => { void supabase.removeChannel(channel) }
  }, [loadMessages, receive])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: messages.length > 1 ? 'smooth' : 'auto' })
  }, [messages])

  const sendMessage = async (event?: FormEvent) => {
    event?.preventDefault()
    const message = draft.trim()
    if (!message || sending || !online) return

    if (deletedDuringSend.current) return
    const deleted = new Set<string>()
    deletedDuringSend.current = deleted
    setSending(true)
    setDraft('')
    setError(null)
    try {
      const { data, error: insertError } = await supabase.from('chat_messages').insert({
        user_id: currentUserId,
        message,
      }).select('*').single()

      if (insertError || !data) throw insertError
      const sent = data as ChatMessage
      if (!deleted.has(sent.id)) receive(sent)
    } catch {
      setDraft((current) => current || draft)
      setError('Nie udało się wysłać wiadomości.')
    } finally {
      deletedDuringSend.current = null
      setSending(false)
    }
  }

  const onDraftKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void sendMessage()
    }
  }

  return (
    <div className="dialog-backdrop chat-backdrop" role="presentation" onMouseDown={onClose}>
      <section className="chat-panel" role="dialog" aria-modal="true" aria-labelledby="chat-title" onMouseDown={(event) => event.stopPropagation()}>
        <header className="chat-header">
          <div>
            <p className="eyebrow"><MessageCircle size={15} /> Czat grupowy</p>
            <h2 id="chat-title">Rozmowa graczy</h2>
          </div>
          <div className="chat-header-actions">
            <button className="icon-button" type="button" onClick={() => void loadMessages()} disabled={loading} aria-label="Odśwież czat" title="Odśwież czat">
              <RefreshCw size={18} className={loading ? 'spin' : ''} />
            </button>
            <button className="icon-button" type="button" onClick={onClose} aria-label="Zamknij czat"><X size={20} /></button>
          </div>
        </header>

        <div className="chat-messages" aria-live="polite">
          {loading && messages.length === 0 ? (
            <p className="empty-state">Pobieranie wiadomości…</p>
          ) : messages.length === 0 ? (
            <p className="empty-state">Czat jest pusty. Napisz pierwszą wiadomość.</p>
          ) : messages.map((message) => {
            const profile = profileById.get(message.user_id)
            const own = message.user_id === currentUserId
            return (
              <article className={`chat-message${own ? ' own' : ''}`} key={message.id}>
                {profile ? <Avatar profile={profile} size="small" /> : <div className="avatar small">?</div>}
                <div className="chat-bubble">
                  <div className="chat-message-meta">
                    <strong>{profile?.display_name || 'Nieznany użytkownik'}</strong>
                    <time dateTime={message.created_at}>{formatTime(message.created_at)}</time>
                  </div>
                  <p>{message.message}</p>
                </div>
              </article>
            )
          })}
          <div ref={bottomRef} />
        </div>

        {!online && <p className="form-message" role="status">Brak internetu. Wiadomość nie zostanie wysłana automatycznie.</p>}
        {error && <p className="form-message" role="status">{error}</p>}

        <form className="chat-composer" onSubmit={(event) => void sendMessage(event)}>
          <label>
            <span className="sr-only">Wiadomość</span>
            <textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value.slice(0, 500))}
              onKeyDown={onDraftKeyDown}
              placeholder="Napisz wiadomość…"
              rows={3}
              maxLength={500}
            />
            <small className="character-count">Enter — wyślij · Shift+Enter — nowa linia · {draft.length}/500</small>
          </label>
          <button className="primary-button" type="submit" disabled={sending || !draft.trim() || !online}>
            <Send size={18} /> {sending ? 'Wysyłanie…' : 'Wyślij'}
          </button>
        </form>
      </section>
    </div>
  )
}
