// Supabase(인터넷 데이터베이스)에 연결하는 코드예요.
// 앱 어디서든 `import { supabase } from '@/lib/supabase'` 로 가져다 쓰면 돼요.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

// .env 파일에 적은 값을 읽어 와요. (코드에 키를 직접 쓰지 않기 위해서예요)
// 이 둘은 "공개해도 되는" 값이에요. 진짜 보호는 데이터베이스 규칙(RLS)이 해요.
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';

// .env 를 아직 안 채웠는지 알려 주는 값. 화면에서 친절한 안내를 보여 줄 때 써요.
export const isSupabaseConfigured = supabaseUrl.length > 0 && supabaseKey.length > 0;

// 연결 객체를 만들어요.
// 보안을 위해 기기마다 "익명 로그인"을 해요. (lib/auth.ts)
// 로그인 표(세션)를 기기에 저장해야(persistSession) 앱을 껐다 켜도 같은 사람으로 인정돼요.
// 저장 안 하면 켤 때마다 새 사람이 돼서 내 만남을 못 보게 돼요.
export const supabase = createClient(
  isSupabaseConfigured ? supabaseUrl : 'https://not-configured.supabase.co',
  isSupabaseConfigured ? supabaseKey : 'not-configured',
  {
    auth: {
      storage: AsyncStorage, // 아이폰은 기기 저장소, 웹은 브라우저 저장소(localStorage)
      persistSession: true,
      autoRefreshToken: true, // 로그인 표가 만료되기 전에 자동으로 새로 받아요
      // 카카오 로그인(lib/kakao-login.ts)용 설정:
      // pkce: 돌아올 때 주소에 로그인 표 대신 "일회용 code"만 실어 오는 안전한 방식
      // detectSessionInUrl: 웹은 카카오에서 돌아온 주소의 code를 자동으로 로그인 표로 바꿔요
      flowType: 'pkce',
      detectSessionInUrl: Platform.OS === 'web',
    },
  },
);

// 아이폰 앱이 화면에 보일 때만 로그인 표를 자동 갱신해요. (Supabase 공식 안내 방식)
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
