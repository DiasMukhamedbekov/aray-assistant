import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn(
    'Не найдены VITE_SUPABASE_URL или VITE_SUPABASE_ANON_KEY в файле .env.local'
  )
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey)