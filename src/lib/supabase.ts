// Supabase(인터넷 데이터베이스)에 연결하는 코드예요.
// 앱 어디서든 `import { supabase } from '@/lib/supabase'` 로 가져다 쓰면 돼요.
import { createClient } from '@supabase/supabase-js';

// .env 파일에 적은 값을 읽어 와요. (코드에 키를 직접 쓰지 않기 위해서예요)
// ?? '' : 값이 없으면 빈 글자로 대신해요.
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';

// .env 를 아직 안 채웠는지 알려 주는 값. 화면에서 친절한 안내를 보여 줄 때 써요.
export const isSupabaseConfigured = supabaseUrl.length > 0 && supabaseKey.length > 0;

// 연결 객체를 만들어요.
// 우리 앱은 로그인을 쓰지 않아서, 로그인 상태를 저장하는 기능(persistSession)은 꺼 둬요.
// 값이 비어 있으면 createClient가 오류를 내기 때문에, 그럴 땐 가짜 주소를 넣어 앱이 멈추지 않게 해요.
export const supabase = createClient(
  isSupabaseConfigured ? supabaseUrl : 'https://not-configured.supabase.co',
  isSupabaseConfigured ? supabaseKey : 'not-configured',
  { auth: { persistSession: false, autoRefreshToken: false } },
);
