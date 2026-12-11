import 'react-native-url-polyfill/auto';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, AppState, Image, Keyboard, KeyboardAvoidingView, Linking, Modal, Platform, SafeAreaView,
  ScrollView, Share, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, View
} from 'react-native';
import WebView from 'react-native-webview';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import * as Notifications from 'expo-notifications';
import { createClient, processLock } from '@supabase/supabase-js';
import { ProfileScreen, ChatScreen, AlertsScreen } from './KarmicScreens';
import KarmicVideoStudio from './KarmicVideoStudio';

const KARMIC_APP_VERSION = '1.0.3';
const KARMIC_UPDATE_CONFIG_URL = 'https://raw.githubusercontent.com/Aspmodders1/hyperlocal-mvp/main/app-update.json';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

const SUPABASE_URL = 'https://lcaeyihygysnmepghdud.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_o6wDyZ1dCloX6G3VLBULLw_PT5_1iWd';

let supabase = null;
let supabaseInitError = null;
try {
  supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
      lock: processLock,
    },
  });
} catch (error) {
  supabaseInitError = error;
  console.warn('[Karmic Supabase client init]', error?.stack || error?.message || error);
}

const MAP_HTML = [
  '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">',
  '<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">',
  '<style>html,body,#map{height:100%;width:100%;margin:0;background:#0B0E14}.leaflet-control-attribution{font-size:9px}</style></head><body><div id="map"></div>',
  '<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script><script>',
  'const data=__MAP_DATA__;const map=L.map("map",{zoomControl:true,preferCanvas:true}).setView([22.5,79],5);',
  'L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"&copy; OpenStreetMap contributors"}).addTo(map);',
  'const bounds=[];const renderer=L.canvas({padding:0.25});',
  'if(data.coords&&Number.isFinite(data.coords.latitude)&&Number.isFinite(data.coords.longitude)){',
  'const center=[data.coords.latitude,data.coords.longitude];',
  '[2000,5000,10000].forEach(function(radius){L.circle(center,{renderer:renderer,radius:radius,color:"#34D399",weight:1,opacity:0.45,fill:false,dashArray:"5 7"}).addTo(map);});',
  'L.circleMarker(center,{renderer:renderer,radius:8,color:"#0B0E14",weight:2,fillColor:"#34D399",fillOpacity:1}).addTo(map).bindTooltip("YOU · "+(data.area||"Your area"),{permanent:true,direction:"top",className:"karmic-you"});bounds.push(center);}',
  '(data.items||[]).forEach(function(item){if(!Number.isFinite(item.lat)||!Number.isFinite(item.lng))return;',
  'const isRequest=item.type==="request";const marker=L.circleMarker([item.lat,item.lng],{renderer:renderer,radius:7,color:"#0B0E14",weight:2,fillColor:isRequest?"#F4C95D":"#34D399",fillOpacity:1}).addTo(map);',
  'const label=(item.title|| (isRequest?"Open favour":"Community post"))+(isRequest&&item.reward>0?" · "+item.reward+" coins":"");marker.bindTooltip(label,{direction:"top"});',
  'marker.on("click",function(){window.ReactNativeWebView.postMessage(JSON.stringify({type:item.type,id:item.id}));});bounds.push([item.lat,item.lng]);});',
  'if(bounds.length){map.fitBounds(bounds,{padding:[24,24],maxZoom:14});}else if(data.coords){map.setView([data.coords.latitude,data.coords.longitude],13);}',
  'setTimeout(function(){map.invalidateSize();},150);',
  '</script></body></html>'
].join('');

class KarmicErrorBoundary extends React.Component {
  static getDerivedStateFromError(error) {
    return { error, details: error?.stack || '' };
  }
  constructor(props) {
    super(props);
    this.state = { error: null, details: '' };
    this.previousGlobalHandler = null;
  }
  componentDidMount() {
    try {
      const errorUtils = global.ErrorUtils;
      if (errorUtils?.setGlobalHandler) {
        this.previousGlobalHandler = errorUtils.getGlobalHandler?.() || null;
        this.globalErrorHandler = (error, isFatal) => {
          console.error('[Karmic uncaught JavaScript error]', error?.stack || error?.message || error, { isFatal: !!isFatal });
          // Keep React Native's original fatal-error handling and diagnostics intact.
          if (this.previousGlobalHandler && this.previousGlobalHandler !== this.globalErrorHandler) {
            this.previousGlobalHandler(error, isFatal);
          }
        };
        errorUtils.setGlobalHandler(this.globalErrorHandler);
      }
    } catch (error) {
      console.warn('Karmic global error handler setup:', error?.message || error);
    }
  }
  componentDidCatch(error, info) {
    this.setState({ error, details: [error?.stack, info?.componentStack].filter(Boolean).join('\n\n') });
  }
  componentWillUnmount() {
    try {
      if (this.previousGlobalHandler && global.ErrorUtils?.setGlobalHandler) {
        global.ErrorUtils.setGlobalHandler(this.previousGlobalHandler);
      }
    } catch (error) {
      console.warn('Karmic global handler restore:', error?.message || error);
    }
  }
  render() {
    if (this.state.error) {
      return (
        <View style={{ flex: 1, backgroundColor: '#0B0E14', padding: 22, justifyContent: 'center' }}>
          <Text style={{ color: '#34D399', fontSize: 12, fontWeight: '900', letterSpacing: 1.2 }}>KARMIC • SAFE ERROR SCREEN</Text>
          <Text style={{ color: '#F5F7FA', fontSize: 22, fontWeight: '900', marginTop: 12 }}>App mein error aaya</Text>
          <Text selectable style={{ color: '#D8E2E8', fontSize: 14, lineHeight: 21, marginTop: 10 }}>{this.state.error.message || 'Unknown error'}</Text>
          <ScrollView style={{ maxHeight: 260, marginTop: 12, padding: 12, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.06)' }}>
            <Text selectable style={{ color: '#91A0AE', fontSize: 10, lineHeight: 15 }}>{this.state.details || 'No stack trace was provided by the runtime.'}</Text>
          </ScrollView>
          <Text style={{ color: '#34D399', fontSize: 11, marginTop: 14 }}>Aap is screen ka screenshot lekar exact error share kar sakte hain.</Text>
        </View>
      );
    }
    return this.props.children;
  }
}


function decodeNewsEntities(value) {
  return String(value || '').replace(/&(#x[0-9a-f]+|#\d+|amp|quot|apos|#39|lt|gt|nbsp);/gi, (match, entity) => {
    const key = entity.toLowerCase();
    if (key === 'amp') return '&'; if (key === 'quot') return '"';
    if (key === 'apos' || key === '#39') return "'"; if (key === 'lt') return '<';
    if (key === 'gt') return '>'; if (key === 'nbsp') return ' ';
    if (key.startsWith('#x')) return String.fromCodePoint(parseInt(key.slice(2), 16));
    if (key.startsWith('#')) return String.fromCodePoint(parseInt(key.slice(1), 10));
    return match;
  });
}
function cleanNewsText(value) {
  let text = decodeNewsEntities(value);
  text = text.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1');
  text = text.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ');
  text = text.replace(/<a\b[^>]*>([\s\S]*?)<\/a>/gi, '$1');
  text = text.replace(/<[^>]*>/g, ' ');
  return decodeNewsEntities(text).replace(/\s+/g, ' ').trim();
}

export default function App() {
  if (supabaseInitError) {
    return (
      <View style={{ flex: 1, backgroundColor: '#0B0E14', padding: 22, justifyContent: 'center' }}>
        <Text style={{ color: '#34D399', fontSize: 12, fontWeight: '900' }}>KARMIC • STARTUP FALLBACK</Text>
        <Text style={{ color: '#F5F7FA', fontSize: 22, fontWeight: '900', marginTop: 12 }}>Supabase client start nahi hua</Text>
        <Text selectable style={{ color: '#D8E2E8', fontSize: 13, lineHeight: 20, marginTop: 10 }}>{supabaseInitError?.message || String(supabaseInitError)}</Text>
      </View>
    );
  }
  return <KarmicErrorBoundary><AppContent /></KarmicErrorBoundary>;
}

// Guard selected task/chat state during the first render before any request is loaded. Cloud APK builds use GitHub Actions. without EAS quota. and preinstalled Android SDK.
function AppContent() {
  const [session, setSession] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [startupError, setStartupError] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authMode, setAuthMode] = useState('signin');
  const [screen, setScreen] = useState('login');
  const [busy, setBusy] = useState(false);
  const [locationText, setLocationText] = useState('Location not enabled');
  const [coords, setCoords] = useState(null);
  const [posts, setPosts] = useState([]);
  const [localNews, setLocalNews] = useState([]);
  const [localNewsLoading, setLocalNewsLoading] = useState(false);
  const [selectedNewsArticle, setSelectedNewsArticle] = useState(null);
  const [postTitle, setPostTitle] = useState('');
  const [postDescription, setPostDescription] = useState('');
  const [postCategory, setPostCategory] = useState('general');
  const [postMedia, setPostMedia] = useState(null);
  const [mediaViewerPost, setMediaViewerPost] = useState(null);
  const [walletVisible, setWalletVisible] = useState(false);
  const [walletBalance, setWalletBalance] = useState(0);
  const [monthlyCoinsRemaining, setMonthlyCoinsRemaining] = useState(0);
  const [walletTransactions, setWalletTransactions] = useState([]);
  const [coinTargetPost, setCoinTargetPost] = useState(null);
  const [coinAmount, setCoinAmount] = useState('50');
  const [feedLoading, setFeedLoading] = useState(false);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [chatLoading, setChatLoading] = useState(false);
  const [viewMode, setViewMode] = useState('feed');
  const [profileTab, setProfileTab] = useState('posts');
  const [feedCategory, setFeedCategory] = useState('all');
  const [radarZone, setRadarZone] = useState(10);
  const [selectedMapPin, setSelectedMapPin] = useState(null);
  const [feedTab, setFeedTab] = useState('posts');
  const feedScrollRef = useRef(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [requestCategoryFilter, setRequestCategoryFilter] = useState('all');
  const [createVisible, setCreateVisible] = useState(false);
  const [createMode, setCreateMode] = useState('post');
  const [profileVisible, setProfileVisible] = useState(false);
  const [requestTitle, setRequestTitle] = useState('');
  const [requestDescription, setRequestDescription] = useState('');
  const [requestCategory, setRequestCategory] = useState('delivery');
  const [favorRequests, setFavorRequests] = useState([]);
  const [milestone4Loading, setMilestone4Loading] = useState(false);
  const [chatRequest, setChatRequest] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatPreviews, setChatPreviews] = useState({});
  const [chatDraft, setChatDraft] = useState('');
  const [chatPartnerRating, setChatPartnerRating] = useState(null);
  const [profileReputation, setProfileReputation] = useState(null);
  const [profileTrustCount, setProfileTrustCount] = useState(0);
  const [profileName, setProfileName] = useState('');
  const [profileHandle, setProfileHandle] = useState('');
  const [profilePublicId, setProfilePublicId] = useState('');
  const [publicProfile, setPublicProfile] = useState(null);
  const [publicProfilePosts, setPublicProfilePosts] = useState([]);
  const [publicProfileLoading, setPublicProfileLoading] = useState(false);
  const [trustRequestStatus, setTrustRequestStatus] = useState(null);
  const [trustRequestId, setTrustRequestId] = useState(null);
  const [directChatVisible, setDirectChatVisible] = useState(false);
  const [directPartner, setDirectPartner] = useState(null);
  const [directMessages, setDirectMessages] = useState([]);
  const [directDraft, setDirectDraft] = useState('');
  const [directChatLoading, setDirectChatLoading] = useState(false);
  const [trustRequestStates, setTrustRequestStates] = useState({});
  const [profileAvatarUrl, setProfileAvatarUrl] = useState(null);
  const [profileCoverUrl, setProfileCoverUrl] = useState(null);
  const [bookmarkedPostIds, setBookmarkedPostIds] = useState([]);
  const [profileBio, setProfileBio] = useState('');
  const [profileArea, setProfileArea] = useState('');
  const [profileSkills, setProfileSkills] = useState([]);
  const [profileInterests, setProfileInterests] = useState([]);
  const [profileBadges, setProfileBadges] = useState([]);
  const [profileEditing, setProfileEditing] = useState(false);
  const [profileDraft, setProfileDraft] = useState({ displayName: '', handle: '', avatarUrl: '', coverUrl: '', bio: '', area: '', skills: '', interests: '', badges: '' });
  const [profileActivity, setProfileActivity] = useState({ completedCount: 0, recent: [] });
  const [ratingDraft, setRatingDraft] = useState({ bodyLanguage: 5, style: 5, reputation: 5 });
  const [ratedRequestIds, setRatedRequestIds] = useState([]);
  const [pendingRatings, setPendingRatings] = useState([]);
  const [blockedUserIds, setBlockedUserIds] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [notificationsVisible, setNotificationsVisible] = useState(false);
  const [updateInfo, setUpdateInfo] = useState(null);

  async function checkForKarmicUpdate() {
    try {
      const response = await fetch(KARMIC_UPDATE_CONFIG_URL + '?t=' + Date.now(), { headers: { 'Cache-Control': 'no-cache' } });
      if (!response.ok) return;
      const info = await response.json();
      const current = KARMIC_APP_VERSION.split('.').map(Number);
      const latest = String(info.latestVersion || '').split('.').map(Number);
      const newer = latest.length === 3 && latest.some((part, index) => part > (current[index] || 0) && latest.slice(0, index).every((v, i) => v === (current[i] || 0)));
      if (newer && info.downloadUrl) setUpdateInfo(info);
    } catch (error) {
      console.warn('[Karmic update check]', error?.message || error);
    }
  }

  async function ensureKarmicNotificationPermission() {
    try {
      await Notifications.setNotificationChannelAsync('karmic-alerts', {
        name: 'Karmic Alerts',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 150, 250],
        lightColor: '#34D399',
      });
      const asked = await AsyncStorage.getItem('karmic_notification_permission_asked_v1');
      if (asked) return;
      await AsyncStorage.setItem('karmic_notification_permission_asked_v1', '1');
      const current = await Notifications.getPermissionsAsync();
      if (!current.granted) await Notifications.requestPermissionsAsync();
    } catch (error) {
      console.warn('[Karmic notification permission]', error?.message || error);
    }
  }

  async function runStartupTasks(user) {
    const results = await Promise.allSettled([
      ensureProfile(user),
      loadFeed(undefined, user.id),
      loadLocalNews(),
      loadMilestone4(user.id),
      loadNotifications(user.id),
      loadBlockedUsers(user.id),
      loadWallet(user.id),
      loadBookmarks(user.id),
    ]);
    const failures = results.filter(result => result.status === 'rejected')
      .map(result => result.reason?.message || String(result.reason));
    if (failures.length) {
      const message = 'Kuch startup data load nahi hua: ' + failures.join(' | ');
      console.warn('[Karmic startup tasks]', message);
      setStartupError(message);
    } else {
      setStartupError(null);
    }
  }

  useEffect(() => {
    let mounted = true;
    let authSubscription = null;
    let bootstrappedUserId = null;
    const bootstrapSession = async activeSession => {
      const userId = activeSession?.user?.id;
      if (!userId || !mounted || bootstrappedUserId === userId) return;
      // Avoid duplicate feed/profile queries from getSession + INITIAL_SESSION
      // and avoid reloading everything for routine TOKEN_REFRESHED events.
      bootstrappedUserId = userId;
      setSession(activeSession);
      setScreen('home');
      setAuthReady(true);
      await runStartupTasks(activeSession.user);
      ensureKarmicNotificationPermission();
      checkForKarmicUpdate();
    };
    const runSessionBootstrap = async () => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (!mounted) return;
        if (!data?.session) {
          setSession(null);
          setScreen('login');
          setAuthReady(true);
          return;
        }
        await bootstrapSession(data.session);
      } catch (error) {
        console.warn('[Karmic startup/session]', error?.stack || error?.message || error);
        if (mounted) {
          setStartupError(error?.message || String(error));
          setAuthReady(true);
        }
      }
    };
    runSessionBootstrap();

    try {
      const { data: listener, error } = supabase.auth.onAuthStateChange((_event, nextSession) => {
        if (!mounted) return;
        if (!nextSession) {
          bootstrappedUserId = null;
          setSession(null);
          setScreen('login');
          if (_event !== 'INITIAL_SESSION') setAuthReady(true);
          return;
        }
        setSession(nextSession);
        setScreen('home');
        setAuthReady(true);
        if (bootstrappedUserId === nextSession.user.id) return;
        setTimeout(() => {
          if (!mounted) return;
          bootstrapSession(nextSession).catch(error => {
            console.warn('[Karmic auth listener]', error?.stack || error?.message || error);
            if (mounted) setStartupError(error?.message || String(error));
          });
        }, 0);
      });
      if (error) throw error;
      authSubscription = listener?.subscription || null;
    } catch (error) {
      console.warn('[Karmic auth listener setup]', error?.stack || error?.message || error);
      if (mounted) setStartupError(error?.message || String(error));
    }
    return () => {
      mounted = false;
      try { authSubscription?.unsubscribe?.(); } catch (error) { console.warn('Auth unsubscribe:', error?.message); }
    };
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', nextState => {
      if (nextState === 'active') checkForKarmicUpdate();
    });
    return () => subscription?.remove?.();
  }, []);

  // Refresh the cached Bihar/Rohtas feed when the app returns to foreground.
  // The Edge Function enforces its own 3-hour cache window, so this is a cheap cache read between refreshes.
  useEffect(() => {
    if (!session?.user?.id) return;
    const subscription = AppState.addEventListener('change', nextState => {
      if (nextState === 'active') loadLocalNews();
    });
    return () => subscription?.remove?.();
  }, [session?.user?.id]);

  async function ensureProfile(user) {
    if (!user?.id) return;
    try {
      const { error } = await supabase.from('users').upsert({
        id: user.id, email: user.email || null,
      }, { onConflict: 'id' });
      if (error) console.warn('Profile setup:', error.message);
      const { data: userProfile, error: profileError } = await supabase.from('users')
        .select('public_id,display_name,handle,avatar_url,cover_url,bio,location_label,skills,interests,badges').eq('id', user.id).maybeSingle();
      if (profileError) console.warn('Profile read:', profileError.message);
      setProfilePublicId(userProfile?.public_id || '');
      setProfileName(userProfile?.display_name || user.email?.split('@')[0] || 'Community member');
      setProfileHandle(userProfile?.handle || user.email?.split('@')[0] || 'karmic.member');
      setProfileAvatarUrl(userProfile?.avatar_url || null);
      setProfileCoverUrl(userProfile?.cover_url || null);
      setProfileBio(userProfile?.bio || '');
      setProfileArea(userProfile?.location_label || '');
      setProfileSkills(Array.isArray(userProfile?.skills) ? userProfile.skills : []);
      setProfileInterests(Array.isArray(userProfile?.interests) ? userProfile.interests : []);
      setProfileBadges(Array.isArray(userProfile?.badges) ? userProfile.badges : []);
      const { data: reputationData, error: reputationError } = await supabase.rpc('get_user_reputation', { target_user_id: user.id });
      if (reputationError) console.warn('Profile reputation:', reputationError.message);
      setProfileReputation(reputationData?.[0] || { body_language_score: 0, style_score: 0, reputation_score: 0, overall_reputation_score: 0, rating_count: 0 });
      const { count: trustCount, error: trustCountError } = await supabase.from('user_trust_points').select('*', { count: 'exact', head: true }).eq('receiver_id', user.id);
      if (trustCountError) console.warn('Profile trust count:', trustCountError.message);
      else setProfileTrustCount(trustCount || 0);
    } catch (error) {
      console.warn('[Karmic profile bootstrap]', error?.stack || error?.message || error);
      setProfileName(user.email?.split('@')[0] || 'Community member');
      setProfileReputation(current => current || { body_language_score: 0, style_score: 0, reputation_score: 0, overall_reputation_score: 0, rating_count: 0 });
    }
  }


  async function loadPublicProfile(userIdOrPublicId) {
    const raw = String(userIdOrPublicId || '').trim();
    if (!raw) return;
    setPublicProfileLoading(true);
    try {
      const query = supabase.from('users').select('id,public_id,display_name,handle,avatar_url,cover_url,bio,location_label,skills,interests,badges');
      const isPublicId = /^ASP\d{6,}$/i.test(raw);
      const { data: user, error } = isPublicId
        ? await query.ilike('public_id', raw.toUpperCase()).maybeSingle()
        : await query.eq('id', raw).maybeSingle();
      if (error) throw error;
      if (!user) { Alert.alert('Member nahi mila', 'ASP ID check karke dobara search karein.'); return; }
      if (user.id === session?.user?.id) { setPublicProfile(null); setViewMode('profile'); return; }
      const [{ data: reputation }, { count: trustCount }, { data: posts, error: postsError }, { data: request }] = await Promise.all([
        supabase.rpc('get_user_reputation', { target_user_id: user.id }),
        supabase.from('user_trust_points').select('*', { count:'exact', head:true }).eq('receiver_id', user.id),
        supabase.from('local_posts').select('id,user_id,title,description,category,media_url,media_type,latitude,longitude,created_at').eq('user_id', user.id).eq('status','active').order('created_at',{ascending:false}).limit(100),
        supabase.from('user_trust_requests').select('id,status,sender_id,recipient_id').or('and(sender_id.eq.'+session.user.id+',recipient_id.eq.'+user.id+'),and(sender_id.eq.'+user.id+',recipient_id.eq.'+session.user.id+')').limit(1).maybeSingle(),
      ]);
      if (postsError) throw postsError;
      setPublicProfile({ ...user, reputation: reputation?.[0] || null, trustCount: trustCount || 0 });
      setPublicProfilePosts(posts || []);
      setTrustRequestId(request?.id || null);
      setTrustRequestStatus(request ? (request.sender_id === session.user.id ? 'sent_' + request.status : 'received_' + request.status) : null);
    } catch (error) {
      Alert.alert('Profile load nahi hui', error?.message || 'Please try again.');
    } finally {
      setPublicProfileLoading(false);
    }
  }

  async function searchPublicMember() {
    const id = searchText.trim().toUpperCase();
    if (!/^ASP\d{6,}$/.test(id)) {
      Alert.alert('ASP ID enter karein', 'Member search ke liye ASP ke baad wala number enter karein, jaise ASP000123.');
      return;
    }
    Keyboard.dismiss();
    await loadPublicProfile(id);
  }

  async function requestTrustConnection(targetUserId) {
    if (!session?.user?.id || !targetUserId || targetUserId === session.user.id) return;
    try {
      const { data: existing, error: findError } = await supabase.from('user_trust_requests')
        .select('id,status,sender_id,recipient_id')
        .or('and(sender_id.eq.'+session.user.id+',recipient_id.eq.'+targetUserId+'),and(sender_id.eq.'+targetUserId+',recipient_id.eq.'+session.user.id+')')
        .limit(1).maybeSingle();
      if (findError) throw findError;
      if (existing?.status === 'accepted') {
        setTrustRequestId(existing.id);
        setTrustRequestStatus(existing.sender_id === session.user.id ? 'sent_accepted' : 'received_accepted');
        Alert.alert('Connected', 'Trust accept ho chuka hai. Ab Chat button use kar sakte hain.');
        return;
      }
      if (existing?.status === 'rejected') {
        Alert.alert('Trust request declined', 'Is member ne pehle request decline ki thi.');
        return;
      }
      if (existing?.status === 'pending') {
        setTrustRequestId(existing.id);
        setTrustRequestStatus(existing.sender_id === session.user.id ? 'sent_pending' : 'received_pending');
        Alert.alert('Request pending', existing.sender_id === session.user.id ? 'Aapka Trust request abhi accept hona baaki hai.' : 'Is member ne aapko Trust request bheji hai. Accept karein.');
        return;
      }
      const { data, error } = await supabase.from('user_trust_requests')
        .insert({ sender_id: session.user.id, recipient_id: targetUserId })
        .select('id,status').single();
      if (error) throw error;
      setTrustRequestId(data.id);
      setTrustRequestStatus('sent_pending');
      Alert.alert('Trust request sent', 'Member ko notification bhej di gayi hai. Accept hone ke baad chat khul jayegi.');
      await loadNotifications();
    } catch (error) {
      Alert.alert('Trust request nahi gayi', error?.message || 'Please try again.');
    }
  }

  async function respondToTrustRequest(accept) {
    if (!trustRequestId || !publicProfile?.id || !session?.user?.id) return;
    setBusy(true);
    try {
      const { error } = await supabase.from('user_trust_requests').update({
        status: accept ? 'accepted' : 'rejected',
        responded_at: new Date().toISOString(),
      }).eq('id', trustRequestId).eq('recipient_id', session.user.id).eq('status','pending').select('id,status').maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('Trust request ab update ke liye available nahi hai. Refresh karke dobara try karein.');
      setTrustRequestStatus(accept ? 'received_accepted' : 'received_rejected');
      await loadPublicProfile(publicProfile.id);
      await loadNotifications();
      if (accept) openDirectChat(publicProfile);
    } catch (error) {
      Alert.alert('Request update nahi hua', error?.message || 'Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function loadDirectMessages(partnerId) {
    if (!partnerId || !session?.user?.id) return;
    const me = session.user.id;
    const { data, error } = await supabase.from('user_direct_messages').select('id,sender_id,recipient_id,body,created_at,read_at')
      .or('and(sender_id.eq.'+me+',recipient_id.eq.'+partnerId+'),and(sender_id.eq.'+partnerId+',recipient_id.eq.'+me+')')
      .order('created_at',{ascending:true}).limit(200);
    if (error) throw error;
    setDirectMessages(data || []);
  }

  async function openDirectChat(profile) {
    if (!profile?.id || !session?.user?.id) return;
    setDirectPartner(profile);
    setDirectMessages([]);
    setDirectChatVisible(true);
    setDirectChatLoading(true);
    try {
      await loadDirectMessages(profile.id);
    } catch (error) {
      Alert.alert('Chat unavailable', error?.message || 'Pehle Trust request accept honi chahiye.');
    } finally {
      setDirectChatLoading(false);
    }
  }

  async function sendDirectMessage() {
    const body = directDraft.trim();
    if (!body || !directPartner?.id || !session?.user?.id) return;
    setBusy(true);
    try {
      const { error } = await supabase.from('user_direct_messages').insert({
        sender_id: session.user.id, recipient_id: directPartner.id, body,
      });
      if (error) throw error;
      setDirectDraft('');
      await loadDirectMessages(directPartner.id);
    } catch (error) {
      Alert.alert('Message send nahi hua', error?.message || 'Trust request accept hone ke baad hi chat allowed hai.');
    } finally {
      setBusy(false);
    }
  }

  function parseProfileTags(value) {
    return [...new Set(String(value || '').split(',').map(item => item.trim()).filter(Boolean))].slice(0, 10);
  }

  function beginProfileEdit() {
    setProfileDraft({
      displayName: profileName || '',
      handle: profileHandle || '',
      avatarUrl: profileAvatarUrl || '',
      coverUrl: profileCoverUrl || '',
      bio: profileBio || '',
      area: profileArea || '',
      skills: profileSkills.join(', '),
      interests: profileInterests.join(', '),
      badges: profileBadges.join(', '),
    });
    setProfileEditing(true);
  }

  async function chooseProfileImage(kind) {
    if (!session?.user?.id || !['avatar', 'cover'].includes(kind)) return;
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Gallery permission', 'Profile photo choose karne ke liye gallery permission allow karein.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: kind === 'avatar' ? [1, 1] : [16, 9],
        quality: 0.82,
      });
      if (result.canceled || !result.assets?.length) return;
      const asset = result.assets[0];
      if (asset.fileSize && asset.fileSize > 20 * 1024 * 1024) {
        Alert.alert('File badi hai', '20 MB tak ki image select karein.');
        return;
      }
      setBusy(true);
      const response = await fetch(asset.uri);
      const fileBuffer = await response.arrayBuffer();
      const mimeType = asset.mimeType || 'image/jpeg';
      const extension = (mimeType.split('/')[1] || 'jpg').replace('jpeg', 'jpg').replace(/[^a-z0-9]/gi, '');
      const path = session.user.id + '/profile/' + kind + '-' + Date.now() + '.' + extension;
      const { error: uploadError } = await supabase.storage.from('community-media')
        .upload(path, fileBuffer, { contentType: mimeType, upsert: false });
      if (uploadError) throw uploadError;
      const publicUrl = supabase.storage.from('community-media').getPublicUrl(path).data.publicUrl;
      setProfileDraft(current => ({ ...current, [kind === 'avatar' ? 'avatarUrl' : 'coverUrl']: publicUrl }));
      Alert.alert('Image ready', kind === 'avatar' ? 'Profile photo upload ho gayi. Save Profile dabayein.' : 'Cover photo upload ho gayi. Save Profile dabayein.');
    } catch (error) {
      Alert.alert('Image upload nahi hui', error?.message || 'Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function saveProfile() {
    const displayName = String(profileDraft.displayName || '').trim();
    if (displayName.length < 2 || displayName.length > 40) {
      Alert.alert('Display name check karein', 'Naam 2 se 40 characters ke beech hona chahiye.');
      return;
    }
    const handle = String(profileDraft.handle || '').trim().replace(/^@/, '').toLowerCase();
    if (handle && !/^[a-z0-9._]{3,24}$/.test(handle)) { Alert.alert('Handle check karein', 'Handle 3-24 characters ka ho aur letters, numbers, dot ya underscore use kare.'); return; }
    const bio = String(profileDraft.bio || '').trim().slice(0, 160);
    const area = String(profileDraft.area || '').trim().slice(0, 60);
    const skills = parseProfileTags(profileDraft.skills);
    const interests = parseProfileTags(profileDraft.interests);
    const badges = parseProfileTags(profileDraft.badges);
    setBusy(true);
    try {
      const { error } = await supabase.from('users').update({
        display_name: displayName,
        handle: handle || null,
        avatar_url: String(profileDraft.avatarUrl || '').trim() || null,
        cover_url: String(profileDraft.coverUrl || '').trim() || null,
        bio: bio || null,
        location_label: area || null,
        skills,
        interests,
        badges,
        updated_at: new Date().toISOString(),
      }).eq('id', session.user.id);
      if (error) throw error;
      setProfileName(displayName);
      setProfileHandle(handle || 'karmic.member');
      setProfileAvatarUrl(String(profileDraft.avatarUrl || '').trim() || null);
      setProfileCoverUrl(String(profileDraft.coverUrl || '').trim() || null);
      setProfileBio(bio);
      setProfileArea(area);
      setProfileSkills(skills);
      setProfileInterests(interests);
      setProfileBadges(badges);
      setProfileEditing(false);
      Alert.alert('Profile updated', 'Aapki profile save ho gayi hai.');
    } catch (error) {
      Alert.alert('Profile save nahi hui', error?.message || 'Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function loadWallet(userId = session?.user?.id) {
    if (!userId) return;
    const { data, error } = await supabase.rpc('ensure_monthly_karmic_coins');
    if (error) throw error;
    const wallet = Array.isArray(data) ? data[0] : data;
    setWalletBalance(Number(wallet?.balance || 0));
    setMonthlyCoinsRemaining(Number(wallet?.monthly_free_remaining || 0));
    const { data: ledger, error: ledgerError } = await supabase.from('karmic_coin_ledger')
      .select('id,delta,transaction_type,description,created_at')
      .order('created_at', { ascending: false }).limit(8);
    if (ledgerError) throw ledgerError;
    setWalletTransactions(ledger || []);
  }

  async function loadBookmarks(userId = session?.user?.id) {
    if (!userId) return;
    const { data, error } = await supabase.from('local_post_bookmarks')
      .select('post_id').eq('user_id', userId);
    if (error) throw error;
    setBookmarkedPostIds((data || []).map(row => row.post_id));
  }

  async function togglePostBookmark(post) {
    if (!session?.user?.id || !post?.id) return;
    const exists = bookmarkedPostIds.includes(post.id);
    try {
      const result = exists
        ? await supabase.from('local_post_bookmarks').delete().eq('post_id', post.id).eq('user_id', session.user.id)
        : await supabase.from('local_post_bookmarks').insert({ post_id: post.id, user_id: session.user.id });
      if (result.error) throw result.error;
      setBookmarkedPostIds(current => exists ? current.filter(id => id !== post.id) : [...current, post.id]);
    } catch (error) {
      Alert.alert('Save nahi hua', error?.message || 'Please try again.');
    }
  }

  async function loadProfileSummary(userId = session?.user?.id) {
    if (!userId) return;
    const [countResult, recentResult] = await Promise.all([
      supabase.from('favor_requests').select('id', { count: 'exact', head: true })
        .eq('status', 'completed').or('requester_id.eq.' + userId + ',accepted_by.eq.' + userId),
      supabase.from('favor_requests').select('id,title,completed_at')
        .eq('status', 'completed').or('requester_id.eq.' + userId + ',accepted_by.eq.' + userId)
        .order('completed_at', { ascending: false }).limit(3),
    ]);
    if (countResult.error) console.warn('Profile activity count:', countResult.error.message);
    if (recentResult.error) console.warn('Profile activity history:', recentResult.error.message);
    setProfileActivity({
      completedCount: countResult.count || 0,
      recent: recentResult.data || [],
    });
  }

  async function submitPasswordAuth() {
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      Alert.alert('Email check karein', 'Sahi email address enter karein.');
      return;
    }
    if (password.length < 8) {
      Alert.alert('Password chhota hai', 'Kam se kam 8 characters ka password rakhein.');
      return;
    }
    setBusy(true);
    try {
      const result = authMode === 'signup'
        ? await supabase.auth.signUp({ email: cleanEmail, password })
        : await supabase.auth.signInWithPassword({ email: cleanEmail, password });
      if (result.error) throw result.error;
      if (authMode === 'signup' && !result.data.session) {
        Alert.alert('Account bana diya', 'Agar email confirmation enabled hai, inbox me confirmation link check karein. Uske baad isi email-password se login karein.');
      } else if (result.data.session) {
        setSession(result.data.session);
        setScreen('home');
        await ensureProfile(result.data.session.user);
      }
    } catch (error) {
      Alert.alert(authMode === 'signup' ? 'Sign up failed' : 'Login failed', error?.message || 'Please try again.');
    } finally {
      setBusy(false);
    }
  }

  function distanceKm(a, b) {
    const rad = value => value * Math.PI / 180;
    const dLat = rad(b.latitude - a.latitude);
    const dLon = rad(b.longitude - a.longitude);
    const x = Math.sin(dLat / 2) ** 2 +
      Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) *
      Math.sin(dLon / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  }

  async function loadPublicReputations(userIds) {
    const ids = [...new Set((userIds || []).filter(Boolean))];
    if (!ids.length) return {};
    const [{ data, error }, { data: publicProfiles, error: profileError }] = await Promise.all([
      supabase.rpc('get_public_reputation', { target_user_ids: ids }),
      supabase.from('users').select('id,public_id,display_name,handle,avatar_url,cover_url,location_label').in('id', ids),
    ]);
    if (error) throw error;
    if (profileError) console.warn('Public profile details:', profileError.message);
    const details = Object.fromEntries((publicProfiles || []).map(profile => [profile.id, profile]));
    return Object.fromEntries((data || []).map(profile => [profile.user_id, { ...profile, ...(details[profile.user_id] || {}) }]));
  }

  function renderTaggedText(value) {
    const parts = String(value || '').split(/([#@][A-Za-z0-9_]+)/g);
    return parts.map((part, index) => /^([#@][A-Za-z0-9_]+)$/.test(part)
      ? <Text key={index} style={{color:'#34D399',fontWeight:'800'}} onPress={() => { setViewMode('feed'); setFeedTab('posts'); setFeedCategory('all'); setSearchText(part); }}>{part}</Text>
      : part);
  }

  function reputationBadge(profile) {
    const score = Number(profile?.overall_reputation_score || 0);
    const count = Number(profile?.rating_count || 0);
    if (!count) return 'NEW MEMBER';
    if (score >= 4.5 && count >= 5) return 'TOP TRUST';
    if (score >= 4) return 'TRUSTED';
    return 'RATED MEMBER';
  }

  async function loadLocalNews() {
    setLocalNewsLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('local-news-sync', { body: {} });
      if (error) throw error;
      const articles = Array.isArray(data?.articles) ? data.articles : [];
      setLocalNews(articles);
      return articles;
    } catch (error) {
      console.warn('[Karmic local news sync; using cache]', error?.message || error);
      try {
        const { data, error: cacheError } = await supabase.from('local_news')
          .select('id,article_url,title,summary,content,image_url,source_name,published_at,region,provider,fetched_at')
          .order('published_at', { ascending: false, nullsFirst: false }).limit(60);
        if (cacheError) throw cacheError;
        setLocalNews(data || []);
        return data || [];
      } catch (cacheError) {
        console.warn('[Karmic local news cache]', cacheError?.message || cacheError);
        setLocalNews([]);
        return [];
      }
    } finally {
      setLocalNewsLoading(false);
    }
  }

  async function loadFeed(location = coords, userId = session?.user?.id) {
    setFeedLoading(true);
    try {
      const { data, error } = await supabase.from('local_posts')
        .select('id,user_id,title,description,category,media_url,media_type,latitude,longitude,created_at')
        .eq('status', 'active')
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) throw error;
      const postIds = (data || []).map(post => post.id).filter(Boolean);
      let likes = [];
      let shares = [];
      let trustPoints = [];
      let outgoingTrustRequests = [];
      if (postIds.length) {
        const [likesResult, sharesResult, trustResult] = await Promise.all([
          supabase.from('local_post_likes').select('post_id,user_id').in('post_id', postIds),
          supabase.from('local_post_shares').select('post_id').in('post_id', postIds),
          supabase.from('user_trust_points').select('giver_id,receiver_id').in('receiver_id', [...new Set((data || []).map(post => post.user_id))]),
        ]);
        if (likesResult.error) throw likesResult.error;
        if (sharesResult.error) throw sharesResult.error;
        if (trustResult.error) throw trustResult.error;
        likes = likesResult.data || [];
        shares = sharesResult.data || [];
        trustPoints = trustResult.data || [];
        if (userId) {
          const { data: requests, error: requestsError } = await supabase.from('user_trust_requests')
            .select('recipient_id,status').eq('sender_id', userId)
            .in('recipient_id', [...new Set((data || []).map(post => post.user_id))]);
          if (requestsError) throw requestsError;
          outgoingTrustRequests = requests || [];
        }
      }
      const shareCounts = shares.reduce((counts, row) => {
        counts[row.post_id] = (counts[row.post_id] || 0) + 1;
        return counts;
      }, {});
      const likedPostIds = new Set(likes.filter(row => row.user_id === userId).map(row => row.post_id));
      const trustedUserIds = new Set(trustPoints.filter(row => row.giver_id === userId).map(row => row.receiver_id));
      const trustCounts = trustPoints.reduce((counts, row) => { counts[row.receiver_id] = (counts[row.receiver_id] || 0) + 1; return counts; }, {});
      const trustRequestStatusMap = Object.fromEntries(outgoingTrustRequests.map(row => [row.recipient_id, row.status]));
      const likeCounts = likes.reduce((counts, row) => {
        counts[row.post_id] = (counts[row.post_id] || 0) + 1;
        return counts;
      }, {});
      const blockResult = userId ? await supabase.from('user_blocks').select('blocked_user_id').eq('blocker_id', userId) : { data: [] };
      const hiddenIds = (blockResult.data || []).map(row => row.blocked_user_id);
      setBlockedUserIds(hiddenIds);
      const profiles = await loadPublicReputations((data || []).map(post => post.user_id));
      const visible = (data || []).filter(post => !hiddenIds.includes(post.user_id)).map(post => ({
        ...post,
        profile: profiles[post.user_id] || null,
        likesCount: likeCounts[post.id] || 0,
        likedByMe: likedPostIds.has(post.id),
        sharesCount: shareCounts[post.id] || 0,
        trustCount: trustCounts[post.user_id] || 0,
        trustedByMe: trustedUserIds.has(post.user_id),
        trustRequestStatus: trustRequestStatusMap[post.user_id] || null,
        distance: location && post.latitude != null && post.longitude != null && Number.isFinite(Number(post.latitude)) && Number.isFinite(Number(post.longitude))
          ? distanceKm(location, { latitude: Number(post.latitude), longitude: Number(post.longitude) })
          : null,
      }));
      setPosts(visible);
    } catch (error) {
      Alert.alert('Feed load nahi hua', error?.message || 'Please try again.');
    } finally {
      setFeedLoading(false);
    }
  }

  async function loadBlockedUsers(userId = session?.user?.id) {
    if (!userId) return;
    try {
      const { data, error } = await supabase.from('user_blocks').select('blocked_user_id').eq('blocker_id', userId);
      if (error) throw error;
      setBlockedUserIds((data || []).map(row => row.blocked_user_id));
    } catch (error) {
      console.warn('[Karmic blocked-users load]', error?.stack || error?.message || error);
    }
  }

  async function loadNotifications(userId = session?.user?.id) {
    if (!userId) return;
    setNotificationsLoading(true);
    try {
      const { data, error } = await supabase.from('in_app_notifications')
        .select('id,kind,title,body,request_id,actor_id,created_at,read_at')
        .order('created_at', { ascending: false }).limit(30);
      if (error) throw error;
      setNotifications(data || []);
    } catch (error) {
      Alert.alert('Notifications load nahi hue', error?.message || 'Please retry.');
    } finally {
      setNotificationsLoading(false);
    }
  }

  async function markNotificationRead(notificationId) {
    const readAt = new Date().toISOString();
    const { error } = await supabase.from('in_app_notifications')
      .update({ read_at: readAt }).eq('id', notificationId);
    if (!error) setNotifications(current => current.map(item => item.id === notificationId ? { ...item, read_at: readAt } : item));
  }

  async function openNotification(item) {
    await markNotificationRead(item.id);
    setNotificationsVisible(false);
    if (item.kind === 'trust_request' || item.kind === 'trust_request_accepted' || item.kind === 'direct_message') {
      if (item.actor_id) {
        await loadPublicProfile(item.actor_id);
        if (item.kind === 'trust_request_accepted' || item.kind === 'direct_message') {
          const { data: actor } = await supabase.from('users').select('id,public_id,display_name,handle,avatar_url,cover_url,bio,location_label').eq('id', item.actor_id).maybeSingle();
          if (actor) openDirectChat(actor);
        }
      }
      return;
    }
    if (item.kind === 'new_rating') {
      await ensureProfile(session.user);
      await loadProfileSummary(session.user.id);
      setProfileVisible(true);
      return;
    }
    if (!item.request_id) {
      await loadNotifications();
      return;
    }
    const { data, error } = await supabase.from('favor_requests')
      .select('id,requester_id,accepted_by,title,description,category,latitude,longitude,status,requester_completed_at,helper_completed_at,completed_at')
      .eq('id', item.request_id).maybeSingle();
    if (error || !data) {
      Alert.alert('Task unavailable', 'Yeh task ab available nahi hai.');
      return;
    }
    if (data.requester_id !== session.user.id && data.accepted_by !== session.user.id) {
      Alert.alert('Task unavailable', 'Yeh task aapke account se linked nahi hai.');
      return;
    }
    await openChat(data);
  }

  async function reportUser(targetUserId, target = {}, reason = 'Inappropriate content or behaviour') {
    if (!targetUserId || targetUserId === session?.user?.id) return;
    const { error } = await supabase.from('user_reports').insert({
      reporter_id: session.user.id, reported_user_id: targetUserId,
      post_id: target.postId || null, request_id: target.requestId || null, reason,
    });
    if (error) Alert.alert('Report nahi hua', error.message);
    else Alert.alert('Report sent', 'Report safety review ke liye submit ho gaya.');
  }

  function showReportOptions(targetUserId, target = {}) {
    Alert.alert('Report', 'Is content ya user ko report karein?', [
      { text: 'Spam', onPress: () => reportUser(targetUserId, target, 'Spam') },
      { text: 'Abusive behaviour', onPress: () => reportUser(targetUserId, target, 'Abusive behaviour') },
      { text: 'Unsafe or misleading', onPress: () => reportUser(targetUserId, target, 'Unsafe or misleading') },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  function blockUser(targetUserId) {
    if (!targetUserId || targetUserId === session?.user?.id) return;
    Alert.alert('Block member?', 'Is member ki posts aur requests aapko nahi dikhengi.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Block', style: 'destructive', onPress: async () => {
        const { error } = await supabase.from('user_blocks').insert({ blocker_id: session.user.id, blocked_user_id: targetUserId });
        if (error && error.code !== '23505') Alert.alert('Block nahi hua', error.message);
        else { setBlockedUserIds(current => [...new Set([...current, targetUserId])]); loadFeed(); loadMilestone4(); }
      } },
    ]);
  }

  async function recordPostVideo() {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Camera permission', 'Video record karne ke liye camera permission allow karein.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['videos'],
      videoMaxDuration: 60,
      quality: 0.8,
    });
    if (result.canceled || !result.assets?.length) return;
    const asset = result.assets[0];
    if (asset.fileSize && asset.fileSize > 20 * 1024 * 1024) {
      Alert.alert('File badi hai', '20 MB tak ki video record/select karein.');
      return;
    }
    setPostMedia({ ...asset, mediaType: 'video', isRecorded: true });
  }

  async function choosePostMedia() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Media permission', 'Photo ya video chunne ke liye gallery permission allow karein.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      allowsEditing: false,
      quality: 0.8,
      videoMaxDuration: 60,
    });
    if (result.canceled || !result.assets?.length) return;
    const asset = result.assets[0];
    if (asset.fileSize && asset.fileSize > 20 * 1024 * 1024) {
      Alert.alert('File badi hai', '20 MB tak ki photo/video select karein.');
      return;
    }
    setPostMedia({ ...asset, mediaType: asset.type === 'video' ? 'video' : 'image' });
  }

  async function togglePostLike(post) {
    if (!post?.id || !session?.user?.id) return;
    const wasLiked = !!post.likedByMe;
    const query = supabase.from('local_post_likes');
    const result = wasLiked
      ? await query.delete().eq('post_id', post.id).eq('user_id', session.user.id)
      : await query.insert({ post_id: post.id, user_id: session.user.id });
    if (result.error && result.error.code !== '23505') {
      Alert.alert('Like update nahi hua', result.error.message);
      return;
    }
    setPosts(current => current.map(item => item.id === post.id ? {
      ...item, likedByMe: !wasLiked,
      likesCount: Math.max(0, Number(item.likesCount || 0) + (wasLiked ? -1 : 1)),
    } : item));
  }

  async function toggleTrustPoint(targetUserId) {
    await requestTrustConnection(targetUserId);
  }

  function buildKarmicShareMessage({ kind, title, description, author, area, distance, category, createdAt }) {
    const clean = value => String(value || '').replace(/\\s+/g, ' ').trim();
    const lines = [
      kind === 'favour' ? 'KARMIC · FAVOUR REQUEST' : 'KARMIC · COMMUNITY POST',
      clean(title) || (kind === 'favour' ? 'Nearby favour request' : 'Community update'),
      clean(description) ? 'Details: ' + clean(description).slice(0, 900) : null,
      clean(author) ? 'Posted by: ' + clean(author) : null,
      clean(category) ? 'Category: ' + clean(category) : null,
      clean(area) ? 'Area: ' + clean(area) : null,
      typeof distance === 'number' && Number.isFinite(distance) ? 'Distance: ' + distance.toFixed(1) + ' km' : null,
      createdAt ? 'Date: ' + new Date(createdAt).toLocaleString() : null,
      '',
      'Shared from Karmic app',
    ].filter(value => value !== null && value !== undefined);
    return lines.join('\\n');
  }

  async function shareFavourRequest(request) {
    if (!request?.id) return;
    try {
      const distance = request && coords
        ? distanceKm(coords, { latitude: Number(request.latitude), longitude: Number(request.longitude) })
        : null;
      await Share.share({
        message: buildKarmicShareMessage({
          kind: 'favour',
          title: request.title,
          description: request.description,
          author: request.requesterProfile?.display_name || 'Karmic member',
          area: request.requesterProfile?.location_label || request.requesterProfile?.area || null,
          distance,
          category: request.category,
          createdAt: request.created_at,
        }),
      });
    } catch (error) {
      Alert.alert('Share nahi hua', error?.message || 'Please try again.');
    }
  }

  async function sharePost(post) {
    if (!post?.id) return;
    try {
      const result = await Share.share({
        message: buildKarmicShareMessage({
          kind: 'post',
          title: post.title,
          description: post.description,
          author: post.profile?.display_name || post.profile?.handle || 'Karmic member',
          area: post.profile?.location_label || post.profile?.area || null,
          distance: typeof post.distance === 'number' ? post.distance : null,
          category: post.category,
          createdAt: post.created_at,
        }),
      });
      if (result.action !== Share.sharedAction) return;
      const { error } = await supabase.from('local_post_shares').insert({ post_id: post.id, user_id: session.user.id });
      if (error) throw error;
      setPosts(current => current.map(item => item.id === post.id ? { ...item, sharesCount: Number(item.sharesCount || 0) + 1 } : item));
    } catch (error) {
      Alert.alert('Share record nahi hua', error?.message || 'Please try again.');
    }
  }

  async function sendCoinToPost() {
    const amount = Number.parseInt(coinAmount, 10);
    if (!coinTargetPost?.id || !Number.isInteger(amount) || amount < 1 || amount > 10000) {
      Alert.alert('Coin amount check karein', '1 se 10,000 coins ke beech amount enter karein.');
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.from('karmic_coin_transfers').insert({
        sender_id: session.user.id,
        recipient_id: coinTargetPost.user_id,
        post_id: coinTargetPost.id,
        amount,
      });
      if (error) throw error;
      await loadWallet();
      setCoinTargetPost(null);
      Alert.alert('Coins sent', `${amount} Karmic Coins post creator ko bhej diye gaye.`);
    } catch (error) {
      if (String(error?.message || '').toLowerCase().includes('insufficient')) {
        await loadWallet();
        Alert.alert('Coins kam hain', 'Wallet me itne coins available nahi hain.');
      } else {
        Alert.alert('Coins send nahi hue', error?.message || 'Please try again.');
      }
    } finally {
      setBusy(false);
    }
  }

  function showCoinPurchaseInfo(packCoins, priceInr) {
    Alert.alert(
      'Payment gateway pending',
      `${packCoins.toLocaleString('en-IN')} coins · ₹${priceInr}. Payment provider credentials/webhook abhi connect nahi hain. Payment verify hone se pehle coins credit nahi honge.`,
      [{ text: 'OK' }]
    );
  }

  function closeCreateModal() {
    Keyboard.dismiss();
    setCreateVisible(false);
    setCreateMode('post');
    setPostTitle('');
    setPostDescription('');
    setPostCategory('general');
    setPostMedia(null);
    setRequestTitle('');
    setRequestDescription('');
    setRequestCategory('delivery');
  }

  async function createPost() {
    const title = postTitle.trim() || postDescription.trim().slice(0, 110);
    if (!title && !postMedia) {
      Alert.alert('Post likhein', 'Text, photo ya video me se kuch add karein.');
      return;
    }
    setBusy(true);
    try {
      let mediaUrl = null;
      let mediaType = null;
      if (postMedia?.uri) {
        const response = await fetch(postMedia.uri);
        const fileBuffer = await response.arrayBuffer();
        const mimeType = postMedia.mimeType || (postMedia.mediaType === 'video' ? 'video/mp4' : 'image/jpeg');
        const extension = (mimeType.split('/')[1] || 'jpg').replace('quicktime', 'mov');
        const path = session.user.id + '/' + Date.now() + '.' + extension;
        const { error: uploadError } = await supabase.storage.from('community-media')
          .upload(path, fileBuffer, { contentType: mimeType, upsert: false });
        if (uploadError) throw uploadError;
        mediaUrl = supabase.storage.from('community-media').getPublicUrl(path).data.publicUrl;
        mediaType = postMedia.mediaType;
      }
      const { error } = await supabase.from('local_posts').insert({
        user_id: session.user.id, title: title || (postMedia.mediaType === 'video' ? 'Video post' : 'Photo post'),
        description: postDescription.trim() || null,
        category: postCategory.trim() || 'general',
        media_url: mediaUrl, media_type: mediaType,
        latitude: coords?.latitude ?? null, longitude: coords?.longitude ?? null, status: 'active',
      });
      if (error) throw error;
      closeCreateModal();
      Alert.alert('Post published', 'Aapki post sabhi signed-in users ki feed me dikh sakti hai.');
      await loadFeed();
    } catch (error) {
      Alert.alert('Post publish nahi hui', error?.message || 'Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function loadMilestone4(userId = session?.user?.id) {
    setMilestone4Loading(true);
    try {
      const activeUserId = userId;
      const blockResult = activeUserId ? await supabase.from('user_blocks').select('blocked_user_id').eq('blocker_id', activeUserId) : { data: [] };
      const hiddenIds = (blockResult.data || []).map(row => row.blocked_user_id);
      setBlockedUserIds(hiddenIds);
      const requestResult = await supabase.from('favor_requests')
        .select('id,requester_id,accepted_by,title,description,category,tip_amount,latitude,longitude,status,created_at,requester_completed_at,helper_completed_at')
        .in('status', ['open', 'accepted'])
        .order('created_at', { ascending: false }).limit(100);
      if (requestResult.error) throw requestResult.error;
      const validRequests = (requestResult.data || []).filter(item => item && item.id);
      const conversationIds = validRequests.filter(item => item.accepted_by).map(item => item.id);
      if (conversationIds.length) {
        const { data: recentMessages, error: previewError } = await supabase.from('messages')
          .select('favor_request_id,body,created_at,sender_id,receiver_id,read_at')
          .in('favor_request_id', conversationIds).eq('is_broadcast', false)
          .order('created_at', { ascending: false }).limit(300);
        if (previewError) throw previewError;
        const previews = {};
        (recentMessages || []).forEach(message => {
          const key = message.favor_request_id;
          if (!previews[key]) previews[key] = { body: message.body, created_at: message.created_at, unread: 0 };
          if (message.receiver_id === activeUserId && !message.read_at) previews[key].unread += 1;
        });
        setChatPreviews(previews);
      } else setChatPreviews({});
      const requestProfiles = await loadPublicReputations(validRequests.flatMap(item => [item.requester_id, item.accepted_by]));
      setFavorRequests(validRequests.filter(item => !hiddenIds.includes(item.requester_id) && !hiddenIds.includes(item.accepted_by)).map(item => ({
        ...item,
        requesterProfile: requestProfiles[item.requester_id] || null,
        helperProfile: requestProfiles[item.accepted_by] || null,
      })));
      const ratingResult = await supabase.from('favor_ratings').select('favor_request_id').eq('rater_id', activeUserId);
      if (ratingResult.error) throw ratingResult.error;
      const ratedIds = (ratingResult.data || []).map(row => row.favor_request_id);
      setRatedRequestIds(ratedIds);
      const completedResult = await supabase.from('favor_requests')
        .select('id,requester_id,accepted_by,title,description,created_at,completed_at')
        .eq('status', 'completed')
        .or('requester_id.eq.' + activeUserId + ',accepted_by.eq.' + activeUserId)
        .order('completed_at', { ascending: false }).limit(30);
      if (completedResult.error) throw completedResult.error;
      setPendingRatings((completedResult.data || []).filter(item => item && item.id && !ratedIds.includes(item.id)));
    } catch (error) {
      Alert.alert('Local requests load nahi hue', error?.message || 'Please try again.');
    } finally {
      setMilestone4Loading(false);
    }
  }

  async function submitFavorRequest() {
    const title = requestTitle.trim();
    const latitude = coords?.latitude;
    const longitude = coords?.longitude;
    if (title.length < 3) {
      Alert.alert('Request title likhein', 'Title kam se kam 3 characters ka hona chahiye.');
      return;
    }
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      Alert.alert('Location zaroori hai', 'Pehle header se location enable karein.');
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.from('favor_requests').insert({
        requester_id: session.user.id,
        title,
        description: requestDescription.trim() || null,
        category: requestCategory.trim() || 'general',
        latitude, longitude,
        location_latitude: latitude, location_longitude: longitude,
        status: 'open',
      });
      if (error) throw error;
      closeCreateModal();
      Alert.alert('Request post ho gayi', 'Ab yeh sabhi signed-in users ko dikh sakti hai; accept sirf 10 km ke andar hoga.');
      await loadMilestone4();
    } catch (error) {
      Alert.alert('Request post nahi hui', error?.message || 'Please try again.');
    } finally {
      setBusy(false);
    }
  }


  async function acceptFavorRequest(requestId) {
    const request = favorRequests.find(item => item.id === requestId);
    const km = request && coords ? distanceKm(coords, { latitude: Number(request.latitude), longitude: Number(request.longitude) }) : null;
    if (km === null || !Number.isFinite(km)) {
      Alert.alert('Location needed', 'Accept karne ke liye apni location on karein.');
      return;
    }
    if (km > 10) {
      Alert.alert('10 km limit', 'Request sirf creator se 10 km ke andar accept ho sakti hai.');
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.rpc('accept_favor_request', { request_id: requestId });
      if (error) throw error;
      const acceptedRequest = favorRequests.find(item => item.id === requestId);
      await loadMilestone4();
      if (acceptedRequest) openChat({ ...acceptedRequest, status: 'accepted', accepted_by: session.user.id });
      else Alert.alert('Request accept ho gayi', 'Chat ab request card par available hai.');
    } catch (error) {
      Alert.alert('Accept nahi hua', error?.message || 'Request kisi aur ne accept kar li ho sakti hai.');
    } finally {
      setBusy(false);
    }
  }

  async function completeFavorRequest(requestId) {
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc('complete_favor_request', { request_id: requestId });
      if (error) throw error;
      setChatRequest(current => current?.id === requestId ? { ...current, ...data } : current);
      const finalised = data?.status === 'completed';
      Alert.alert(finalised ? 'Task completed' : 'Confirmation saved', finalised ? 'Dono taraf se completion confirm ho gaya. Ab aap rating de sakte hain.' : 'Aapki confirmation save ho gayi. Doosri taraf ki confirmation ka intezar hai.');
      await loadMilestone4();
      await loadNotifications();
    } catch (error) {
      Alert.alert('Status update nahi hua', error?.message || 'Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function loadChatMessages(requestId) {
    const { data, error } = await supabase.from('messages')
      .select('id,sender_id,receiver_id,body,created_at')
      .eq('favor_request_id', requestId)
      .eq('is_broadcast', false)
      .order('created_at', { ascending: true })
      .limit(200);
    if (error) throw error;
    setChatMessages(data || []);
  }

  async function openChat(request) {
    if (!request?.id || !request?.requester_id || !session?.user?.id) {
      Alert.alert('Chat unavailable', 'Task details abhi load nahi hue. Dobara try karein.');
      return;
    }
    setChatRequest(request);
    setChatMessages([]);
    setChatLoading(true);
    const partnerId = request.requester_id === session.user.id ? request.accepted_by : request.requester_id;
    if (partnerId) {
      const { data, error } = await supabase.rpc('get_user_reputation', { target_user_id: partnerId });
      if (!error) setChatPartnerRating(data?.[0] || null);
    }
    try {
      await loadChatMessages(request.id);
      await supabase.from('messages').update({ read_at: new Date().toISOString() })
        .eq('favor_request_id', request.id).eq('receiver_id', session.user.id).is('read_at', null);
      await loadMilestone4();
    }
    catch (error) { Alert.alert('Chat load nahi hua', error?.message || 'Please retry.'); }
    finally { setChatLoading(false); }
  }

  async function sendChatMessage() {
    const body = chatDraft.trim();
    if (!body || !chatRequest) return;
    const partnerId = chatRequest?.requester_id === session?.user?.id
      ? chatRequest?.accepted_by : chatRequest?.requester_id;
    const latitude = Number(chatRequest.latitude ?? chatRequest.location_latitude);
    const longitude = Number(chatRequest.longitude ?? chatRequest.location_longitude);
    if (!partnerId || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      Alert.alert('Chat unavailable', 'Request participants ya location details missing hain.');
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.from('messages').insert({
        favor_request_id: chatRequest.id,
        sender_id: session.user.id,
        receiver_id: partnerId,
        body,
        latitude,
        longitude,
        is_broadcast: false,
      });
      if (error) throw error;
      setChatDraft('');
      await loadChatMessages(chatRequest.id);
    } catch (error) {
      Alert.alert('Message send nahi hua', error?.message || 'Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function submitFavorRating(request) {
    if (!request?.id || !request?.requester_id || !request?.accepted_by || !session?.user?.id || (request.requester_id !== session.user.id && request.accepted_by !== session.user.id)) return;
    const ratedUserId = request.requester_id === session.user.id ? request.accepted_by : request.requester_id;
    const overall = (ratingDraft.bodyLanguage + ratingDraft.style + ratingDraft.reputation) / 3;
    setBusy(true);
    try {
      const { error } = await supabase.from('favor_ratings').insert({
        favor_request_id: request.id,
        rater_id: session.user.id,
        rated_user_id: ratedUserId,
        rating: Math.round(overall),
        body_language_rating: ratingDraft.bodyLanguage,
        style_rating: ratingDraft.style,
        reputation_rating: ratingDraft.reputation,
      });
      if (error) throw error;
      setRatedRequestIds(current => [...current, request.id]);
      setPendingRatings(current => current.filter(item => item.id !== request.id));
      const { data: updatedPartnerRating } = await supabase.rpc('get_user_reputation', { target_user_id: ratedUserId });
      setChatPartnerRating(updatedPartnerRating?.[0] || chatPartnerRating);
      await ensureProfile(session.user);
      Alert.alert('Rating saved', 'Teeno category ratings save ho gayi hain.');
      await loadNotifications();
    } catch (error) {
      Alert.alert('Rating save nahi hui', error?.message || 'Please try again.');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!session?.user?.id) return undefined;
    let postsTimer = null;
    let requestsTimer = null;
    const refreshPosts = () => {
      if (postsTimer) clearTimeout(postsTimer);
      postsTimer = setTimeout(() => loadFeed(undefined, session.user.id), 350);
    };
    const refreshRequests = () => {
      if (requestsTimer) clearTimeout(requestsTimer);
      requestsTimer = setTimeout(() => loadMilestone4(session.user.id), 350);
    };
    let channel = null;
    try {
      channel = supabase.channel('karmic-notifications-' + session.user.id)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'in_app_notifications', filter: 'user_id=eq.' + session.user.id }, (payload) => {
          loadNotifications(session.user.id);
          loadMilestone4(session.user.id);
          if (payload?.new?.kind === 'coin_tip_received' || payload?.new?.kind === 'monthly_coins_granted') {
            loadWallet(session.user.id).catch(error => console.warn('[Karmic wallet realtime refresh]', error?.message || error));
          }
          Notifications.getPermissionsAsync().then(permission => {
            if (!permission.granted) return;
            return Notifications.scheduleNotificationAsync({
              content: {
                title: payload?.new?.title || 'Karmic alert',
                body: payload?.new?.body || 'Aapke liye ek naya update hai.',
                sound: 'default',
                data: { notificationId: payload?.new?.id || null },
              },
              trigger: null,
            });
          }).catch(error => console.warn('[Karmic local notification]', error?.message || error));
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'local_posts' }, refreshPosts)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'favor_requests' }, refreshRequests)
        .subscribe();
    } catch (error) {
      console.warn('[Karmic realtime setup]', error?.stack || error?.message || error);
    }
    return () => {
      if (postsTimer) clearTimeout(postsTimer);
      if (requestsTimer) clearTimeout(requestsTimer);
      if (channel) supabase.removeChannel(channel).catch(error => console.warn('Realtime cleanup:', error?.message || error));
    };
  }, [session?.user?.id]);

  useEffect(() => {
    if (!chatRequest?.id) return undefined;
    const requestId = chatRequest.id;
    loadChatMessages(requestId).catch(error => console.warn('[Karmic chat initial load]', error?.stack || error?.message || error));
    const refreshTaskStatus = async () => {
      try {
        const { data, error } = await supabase.from('favor_requests')
          .select('id,requester_id,accepted_by,title,description,category,latitude,longitude,status,requester_completed_at,helper_completed_at,completed_at')
          .eq('id', requestId).maybeSingle();
        if (error) throw error;
        if (data) setChatRequest(current => current?.id === requestId ? { ...current, ...data } : current);
      } catch (error) {
        console.warn('[Karmic chat status refresh]', error?.stack || error?.message || error);
      }
    };
    let channel = null;
    try {
      channel = supabase.channel('favor-chat-' + requestId)
        .on('postgres_changes', {
          event: '*', schema: 'public', table: 'messages',
          filter: 'favor_request_id=eq.' + requestId,
        }, () => loadChatMessages(requestId).catch(error => console.warn('Chat realtime refresh:', error?.message || error)))
        .on('postgres_changes', {
          event: 'UPDATE', schema: 'public', table: 'favor_requests',
          filter: 'id=eq.' + requestId,
        }, refreshTaskStatus)
        .subscribe();
    } catch (error) {
      console.warn('[Karmic chat realtime setup]', error?.stack || error?.message || error);
    }
    return () => {
      if (channel) supabase.removeChannel(channel).catch(error => console.warn('Chat realtime cleanup:', error?.message || error));
    };
  }, [chatRequest?.id]);

  async function enableLocation() {
    if (!session?.user?.id) return;
    setBusy(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        setLocationText('Permission not granted');
        Alert.alert('Location permission', 'Aap baad me phone settings se location enable kar sakte hain.');
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const latitude = position.coords.latitude;
      const longitude = position.coords.longitude;
      const { error } = await supabase.from('users')
        .update({ latitude, longitude, updated_at: new Date().toISOString() })
        .eq('id', session.user.id);
      if (error) throw error;
      setCoords({ latitude, longitude });
      setLocationText('Location enabled');
      await loadFeed({ latitude, longitude });
      await loadMilestone4();
    } catch (error) {
      Alert.alert('Could not get location', error.message || 'Please try again.');
    } finally {
      setBusy(false);
    }
  }

  function handleMapMessage(event) {
    try {
      const message = JSON.parse(event.nativeEvent.data);
      if (!['post', 'request'].includes(message.type)) return;
      const source = message.type === 'post' ? posts : favorRequests;
      const item = source.find(entry => String(entry.id) === String(message.id));
      if (item) setSelectedMapPin({ type: message.type, id: item.id });
    } catch (error) {
      console.warn('Map message error:', error.message);
    }
  }

  const mapHtml = useMemo(() => {
    const isNearby = item => !!coords && distanceKm(coords, { latitude: Number(item.latitude), longitude: Number(item.longitude) }) <= radarZone;
    const postPins = posts.filter(post => post.latitude != null && post.longitude != null && Number.isFinite(Number(post.latitude)) && Number.isFinite(Number(post.longitude)) && isNearby(post))
      .map(post => ({ type: 'post', id: post.id, title: post.title, lat: Number(post.latitude), lng: Number(post.longitude) }));
    const requestPins = favorRequests.filter(item => item.latitude != null && item.longitude != null && Number.isFinite(Number(item.latitude)) && Number.isFinite(Number(item.longitude)) && isNearby(item))
      .map(item => ({ type: 'request', id: item.id, title: item.title, reward: Number(item.tip_amount || 0), lat: Number(item.latitude), lng: Number(item.longitude) }));
    const safeJson = JSON.stringify({ items: [...postPins, ...requestPins], coords, area: profileArea }).replace(/</g, '\\u003c');
    return MAP_HTML.replace('__MAP_DATA__', safeJson);
  }, [posts, favorRequests, coords, radarZone, profileArea]);

  const requestCategoryOptions = useMemo(() => {
    const categories = [...new Set(favorRequests.map(item => String(item.category || 'general').trim()).filter(Boolean))];
    return ['all', ...categories.sort((a, b) => a.localeCompare(b))];
  }, [favorRequests]);
  const filteredRequests = useMemo(() => {
    const query = searchText.trim().toLowerCase();
    return favorRequests.filter(item => {
      const category = String(item.category || 'general').trim().toLowerCase();
      const matchesCategory = requestCategoryFilter === 'all' || category === requestCategoryFilter.toLowerCase();
      const searchable = [item.title, item.description, item.category, item.requesterProfile?.display_name].filter(Boolean).join(' ').toLowerCase();
      return matchesCategory && (!query || searchable.includes(query));
    });
  }, [favorRequests, requestCategoryFilter, searchText]);

  const selectedMapItem = useMemo(() => {
    if (!selectedMapPin) return null;
    const source = selectedMapPin.type === 'post' ? posts : favorRequests;
    return source.find(item => String(item.id) === String(selectedMapPin.id)) || null;
  }, [selectedMapPin, posts, favorRequests]);
  const nearbyMapItemCount = coords ? [...posts, ...favorRequests].filter(item => item.latitude != null && item.longitude != null && Number.isFinite(Number(item.latitude)) && Number.isFinite(Number(item.longitude)) && distanceKm(coords, { latitude: Number(item.latitude), longitude: Number(item.longitude) }) <= radarZone).length : 0;
  const selectedMapProfile = selectedMapPin?.type === 'request'
    ? selectedMapItem?.requesterProfile : selectedMapItem?.profile;
  const unreadChatCount = Object.values(chatPreviews).reduce((sum, item) => sum + Number(item?.unread || 0), 0);
  const unreadAlertCount = notifications.filter(item => !item.read_at).length;

  const selectedMapDistance = selectedMapItem && coords
    ? distanceKm(coords, { latitude: Number(selectedMapItem.latitude), longitude: Number(selectedMapItem.longitude) })
    : null;

  async function signOut() {
    setBusy(true);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      setPassword('');
      setPosts([]);
      setCoords(null);
      setLocationText('Location not enabled');
      setViewMode('feed');
    } catch (error) {
      Alert.alert('Sign out failed', error?.message || 'Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" backgroundColor="#0B0E14" translucent={false} />
      {/* Android already resizes the app window for the keyboard. Applying KeyboardAvoidingView height as well double-shrinks the ScrollView and leaves a large blank gap. Keep KAV only for iOS. */}
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={0}>
        <ScrollView ref={feedScrollRef} contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          {startupError ? (
            <View style={{ marginBottom: 12, padding: 13, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(52,211,153,0.35)' }}>
              <Text style={{ color: '#34D399', fontSize: 11, fontWeight: '900' }}>STARTUP WARNING • SAFE MODE</Text>
              <Text selectable style={{ color: '#F5F7FA', fontSize: 12, lineHeight: 18, marginTop: 6 }}>{startupError}</Text>
              <TouchableOpacity onPress={() => { setStartupError(null); supabase.auth.getSession().then(({ data, error }) => { if (error) throw error; if (data?.session) { setSession(data.session); setScreen('home'); return runStartupTasks(data.session.user); } }).catch(error => setStartupError(error?.message || String(error))); }} style={{ marginTop: 10, alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: 'rgba(52,211,153,0.14)' }}>
                <Text style={{ color: '#B9F5DC', fontSize: 11, fontWeight: '800' }}>Retry startup</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {!authReady ? (
            <View style={{flex:1,minHeight:320,alignItems:'center',justifyContent:'center',backgroundColor:'#0B0E14'}}>
              <View style={{width:54,height:54,borderRadius:18,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(52,211,153,0.12)',borderWidth:1,borderColor:'rgba(52,211,153,0.35)'}}><Text style={{color:'#34D399',fontSize:28,fontWeight:'900'}}>✦</Text></View>
              <Text style={{color:'#F5F7FA',fontSize:22,fontWeight:'900',marginTop:14}}>Karmic</Text>
              <ActivityIndicator color="#34D399" style={{marginTop:14}} />
              <Text style={{color:'#91A0AE',fontSize:11,marginTop:8}}>Secure session check ho raha hai…</Text>
            </View>
          ) : screen !== 'home' ? (
            <View style={styles.panel}>
              
              <Text style={styles.heading}>{authMode === 'signup' ? 'Create account' : 'Welcome nearby'}</Text>
              <Text style={styles.subheading}>Email aur password se aasani se sign in karein.</Text>
              <Text style={styles.label}>Email address</Text>
              <TextInput value={email} onChangeText={setEmail} placeholder="you@example.com"
                placeholderTextColor="#81838B" keyboardType="email-address" autoCapitalize="none"
                autoCorrect={false} style={styles.input} />
              <Text style={styles.label}>Password (minimum 8 characters)</Text>
              <TextInput value={password} onChangeText={setPassword} placeholder="Enter password"
                placeholderTextColor="#81838B" secureTextEntry autoCapitalize="none" style={styles.input} />
              <TouchableOpacity style={styles.primaryButton} onPress={submitPasswordAuth} disabled={busy}>
                {busy ? <ActivityIndicator color="#0B0E14" /> : <Text style={styles.primaryText}>{authMode === 'signup' ? 'Create account' : 'Login with password'}</Text>}
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setAuthMode(authMode === 'signup' ? 'signin' : 'signup')}>
                <Text style={styles.link}>{authMode === 'signup' ? 'Already have an account? Login' : 'New here? Create account'}</Text>
              </TouchableOpacity>
              <Text style={styles.footnote}>Secure email + password authentication by Supabase.</Text>
            </View>
          ) : (
            <View style={styles.homeShell}>
              <View style={styles.karmicHeader}>
                <View style={styles.headerBrand}>
                  <View style={styles.logo}><Text style={styles.logoText}>✦</Text></View>
                  <Text style={styles.brand}>Karmic</Text>
                  <TouchableOpacity style={styles.locationPill} onPress={enableLocation} disabled={busy}>
                    <Text style={styles.locationPillText}>↗ 10 km</Text>
                  </TouchableOpacity>
                </View>
                <TouchableOpacity style={styles.walletPill} onPress={() => { setWalletVisible(true); loadWallet().catch(error => Alert.alert('Wallet load nahi hua', error.message)); }}>
                  <Text style={styles.walletPillText}>◉ {walletBalance.toLocaleString('en-IN')}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.headerIcon} onPress={() => {
                    if (searchOpen) {
                      Keyboard.dismiss();
                      setSearchText('');
                      setSearchOpen(false);
                      requestAnimationFrame(() => feedScrollRef.current?.scrollTo({ y: 0, animated: false }));
                    } else {
                      setSearchOpen(true);
                    }
                  }}>
                  <Text style={styles.headerIconText}>⌕</Text>
                </TouchableOpacity>
              </View>
              {viewMode === 'feed' ? <View style={{ flexDirection:'row', alignItems:'center', justifyContent:'space-between', marginBottom:12, paddingHorizontal:3 }}><View style={{flexDirection:'row',alignItems:'center',gap:9}}>{profileAvatarUrl?<Image source={{uri:profileAvatarUrl}} style={{width:36,height:36,borderRadius:18}}/>:<View style={{width:36,height:36,borderRadius:18,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(52,211,153,0.12)',borderWidth:1,borderColor:'rgba(52,211,153,0.3)'}}><Text style={{color:'#34D399',fontSize:16}}>✦</Text></View>}<View><Text style={{color:'#F5F7FA',fontSize:12,fontWeight:'800'}}>{profileName || 'Community member'}</Text><Text style={{color:'#91A0AE',fontSize:10}}>@{profileHandle || session?.user?.email?.split('@')[0] || 'karmic.member'}</Text></View></View><Text style={{color:'#F4C95D',fontSize:11,fontWeight:'800'}}>★ {Number(profileReputation?.overall_reputation_score || 0).toFixed(1)} Reputation</Text></View> : null}
              {searchOpen && viewMode === 'feed' ? <><TextInput value={searchText} onChangeText={setSearchText} placeholder="Search posts or ASP ID (e.g. ASP000123)" placeholderTextColor="#858A95" style={[styles.searchInput, feedTab === "requests" && styles.requestSearchInput]} autoFocus returnKeyType="search" onSubmitEditing={() => /^ASP/i.test(searchText.trim()) ? searchPublicMember() : Keyboard.dismiss()} /><TouchableOpacity onPress={searchPublicMember} style={{alignSelf:'flex-end',paddingHorizontal:15,paddingVertical:8,marginTop:6,marginBottom:8,borderRadius:12,backgroundColor:'rgba(52,211,153,0.12)',borderWidth:1,borderColor:'rgba(52,211,153,0.3)'}}><Text style={{color:'#34D399',fontWeight:'800',fontSize:12}}>Find member by ASP ID</Text></TouchableOpacity></> : null}
              {viewMode === 'feed' ? (
                <>
                  <View style={styles.feedTabs}>
                    <TouchableOpacity style={[styles.feedTab, feedTab === 'posts' && styles.feedTabActive]} onPress={() => setFeedTab('posts')}>
                      <Text style={[styles.feedTabText, feedTab === 'posts' && styles.feedTabTextActive]}>All Posts</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[styles.feedTab, feedTab === 'requests' && styles.feedTabActive]} onPress={() => { setFeedTab('requests'); loadMilestone4(); }}>
                      <Text style={[styles.feedTabText, feedTab === 'requests' && styles.feedTabTextActive]}>Requests</Text>
                    </TouchableOpacity>
                  </View>
                  {feedTab === 'posts' ? (
                    <>
                      <ScrollView horizontal style={{flexGrow:0,maxHeight:40}} showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8,paddingVertical:3,alignItems:'center',flexGrow:0}}>{[['all','All'],['favours','Favours'],['tech','Tech'],['errands','Errands'],['community','Community'],['local-news','Local News']].map(([key,label])=><TouchableOpacity key={key} onPress={()=>{setFeedCategory(key);if(key==='local-news')loadLocalNews();}} style={{alignSelf:'flex-start',height:32,paddingHorizontal:14,borderRadius:18,justifyContent:'center',backgroundColor:feedCategory===key?'rgba(244,201,93,0.15)':'#0B1424',borderWidth:1,borderColor:feedCategory===key?'#806A31':'#19365B'}}><Text style={{color:feedCategory===key?'#F4C95D':'#91A0AE',fontSize:11,fontWeight:'800'}}>{label}</Text></TouchableOpacity>)}</ScrollView>
                      {feedCategory === 'local-news' ? <TouchableOpacity onPress={loadLocalNews} disabled={localNewsLoading} style={{alignSelf:'flex-end',paddingHorizontal:11,paddingVertical:7,borderRadius:12,backgroundColor:'rgba(52,211,153,0.09)',borderWidth:1,borderColor:'rgba(52,211,153,0.24)',marginTop:5,marginBottom:4}}><Text style={{color:'#34D399',fontSize:10,fontWeight:'800'}}>{localNewsLoading ? 'Refreshing…' : '↻ Refresh Bihar / Rohtas news'}</Text></TouchableOpacity> : null}
                      {(feedLoading || (feedCategory === 'local-news' && localNewsLoading) || (feedCategory === 'all' && localNewsLoading)) ? <ActivityIndicator color="#34D399" style={{ margin: 18 }} /> : null}
                      {!feedLoading && feedCategory !== 'local-news' && !posts.some(post => (feedCategory === 'all' || String(post.category || 'community').toLowerCase() === feedCategory) && (!searchText || (post.title + ' ' + (post.description || '') + ' ' + (post.profile?.display_name || '')).toLowerCase().includes(searchText.toLowerCase()))) && !(feedCategory === 'all' && localNews.some(item => !searchText || (item.title + ' ' + (item.summary || '') + ' ' + (item.source_name || '')).toLowerCase().includes(searchText.toLowerCase()))) ? <Text style={styles.emptyStateText}>{searchText ? 'No matching posts or news' : 'No posts or local news yet'}</Text> : null}
                      {feedCategory === 'local-news' && !localNewsLoading && !localNews.some(item => !searchText || (item.title + ' ' + (item.summary || '') + ' ' + (item.source_name || '')).toLowerCase().includes(searchText.toLowerCase())) ? <Text style={styles.emptyStateText}>{searchText ? 'No matching local news' : 'Local news abhi available nahi hai. Refresh karke dobara dekhein.'}</Text> : null}
                      {feedCategory === 'local-news' ? localNews.filter(item => (!searchText || (item.title + ' ' + (item.summary || '') + ' ' + (item.source_name || '')).toLowerCase().includes(searchText.toLowerCase()))).map(item => (
                        <View key={item.id || item.article_url} style={styles.postCard}>
                          <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center'}}>
                            <Text style={{color:'#34D399',fontSize:10,fontWeight:'900',letterSpacing:0.8}}>LOCAL NEWS · {String(item.region || 'BIHAR').toUpperCase()}</Text>
                            <Text style={styles.badgeText}>{item.published_at ? new Date(item.published_at).toLocaleDateString('en-IN',{day:'numeric',month:'short'}) : 'Latest'}</Text>
                          </View>
                          <Text style={[styles.postTitle,{marginTop:10}]}>{cleanNewsText(item.title) || 'Local news update'}</Text>
                          {item.image_url ? <Image source={{uri:item.image_url}} style={[styles.feedImage,{marginTop:10}]} resizeMode="cover" /> : null}
                          {cleanNewsText(item.summary) ? <Text style={[styles.infoText,{marginTop:7}]}>{cleanNewsText(item.summary).slice(0,260)}{cleanNewsText(item.summary).length > 260 ? '…' : ''}</Text> : <Text style={[styles.infoText,{marginTop:7}]}>Is khabar ki short detail abhi available nahi hai. Read more par available information dekhein.</Text>}
                          <Text style={[styles.badgeText,{marginTop:10}]}>{cleanNewsText(item.source_name) || 'News source'} · {item.published_at ? new Date(item.published_at).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'}) : 'Recent'}</Text>
                          <TouchableOpacity style={[styles.acceptGlass,{marginTop:12,alignSelf:'flex-start'}]} onPress={() => setSelectedNewsArticle({...item,title:cleanNewsText(item.title),summary:cleanNewsText(item.summary),source_name:cleanNewsText(item.source_name)})}>
                            <Text style={styles.acceptText}>Read more ↓</Text>
                          </TouchableOpacity>
                        </View>
                      )) : posts.filter(post => (feedCategory === 'all' || String(post.category || 'community').toLowerCase() === feedCategory) && (!searchText || (post.title + ' ' + (post.description || '') + ' ' + (post.profile?.display_name || '')).toLowerCase().includes(searchText.toLowerCase()))).map(post => (
                        <View key={post.id} style={styles.postCard}>
                          <View style={styles.authorRow}>
                            <TouchableOpacity onPress={() => loadPublicProfile(post.user_id)} activeOpacity={0.85}>
                              {post.profile?.avatar_url ? <Image source={{ uri: post.profile.avatar_url }} style={styles.avatar} /> : <View style={styles.avatarFallback}><Text style={styles.avatarInitial}>{(post.profile?.display_name || 'K').slice(0,1).toUpperCase()}</Text></View>}
                            </TouchableOpacity>
                            <TouchableOpacity style={styles.authorDetails} onPress={() => loadPublicProfile(post.user_id)} activeOpacity={0.85}>
                              <Text style={styles.postAuthor}>{post.profile?.display_name || 'Karmic member'}  ✦</Text>
                              <Text style={styles.badgeText}>@{post.profile?.handle || 'karmic.member'} · {post.profile?.public_id || 'ASP ID loading'} · {new Date(post.created_at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}</Text>
                              <Text style={styles.badgeText}>⌖ {post.profile?.location_label || 'Nearby'}{typeof post.distance === 'number' ? ' · '+post.distance.toFixed(1)+' km' : ''} · {reputationBadge(post.profile)} {Number(post.profile?.overall_reputation_score || 0).toFixed(1)} ★</Text>
                            </TouchableOpacity>
                            <View style={{alignItems:'flex-end',gap:4}}><Text style={styles.postDistance}>{typeof post.distance === 'number' ? post.distance.toFixed(1) + ' km' : 'Community'}</Text><TouchableOpacity hitSlop={8} onPress={() => Alert.alert('Post options', 'Is post ke liye kya karna hai?', [{text:'Report',onPress:()=>showReportOptions(post.user_id,{postId:post.id})},{text:'Block user',onPress:()=>blockUser(post.user_id)},{text:'Cancel',style:'cancel'}])}><Text style={{color:'#A7B1BC',fontSize:19,fontWeight:'900'}}>•••</Text></TouchableOpacity></View>
                          </View>
                          <View style={{alignSelf:'flex-start',paddingHorizontal:10,paddingVertical:5,borderRadius:12,backgroundColor:'#071426',borderWidth:1,borderColor:'#19365B',marginTop:8}}><Text style={{color:'#F4C95D',fontSize:10,fontWeight:'800'}}>{String(post.category || 'Community').toUpperCase()}</Text></View>
                          <View style={styles.scorePill}>
                            <Text style={styles.scoreText}>Body {Number(post.profile?.body_language_score || 0).toFixed(1)} · Style {Number(post.profile?.style_score || 0).toFixed(1)} · Reputation {Number(post.profile?.reputation_score || 0).toFixed(1)}</Text>
                          </View>
                          {post.title ? <Text style={styles.postTitle}>{renderTaggedText(post.title)}</Text> : null}
                          {post.description ? <Text style={styles.infoText}>{renderTaggedText(post.description)}</Text> : null}
                          {post.media_type === 'image' && post.media_url ? <TouchableOpacity activeOpacity={0.92} onPress={() => setMediaViewerPost(post)}><Image source={{ uri: post.media_url }} style={styles.feedImage} resizeMode="cover" /><Text style={{color:'#91A0AE',fontSize:9,textAlign:'right',marginTop:4}}>Tap to expand</Text></TouchableOpacity> : null}
                          {post.media_type === 'video' && post.media_url ? <TouchableOpacity style={styles.videoCard} onPress={() => setMediaViewerPost(post)}><Text style={styles.videoText}>▶ Open full-screen video</Text></TouchableOpacity> : null}
                          <Text style={styles.postDate}>{new Date(post.created_at).toLocaleDateString()} · {new Date(post.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
                          <View style={styles.postActionRow}>
                            <TouchableOpacity style={styles.postActionButton} onPress={() => togglePostLike(post)}><Text style={[styles.postActionText, post.likedByMe && styles.postActionActive]}>{post.likedByMe ? '♥ Liked' : '♡ Like'} · {post.likesCount || 0}</Text></TouchableOpacity>
                            <TouchableOpacity style={styles.postActionButton} onPress={() => sharePost(post)}><Text style={styles.postActionText}>↗ Share · {post.sharesCount || 0}</Text></TouchableOpacity>
                            {post.user_id !== session?.user?.id ? <TouchableOpacity style={styles.postActionButton} onPress={() => toggleTrustPoint(post.user_id)}><Text style={[styles.postActionText,post.trustedByMe&&styles.postActionActive]}>{post.trustedByMe?'✓ Trusted':post.trustRequestStatus==='pending'?'⌛ Requested':post.trustRequestStatus==='rejected'?'Trust declined':'✦ Give Trust'} · {post.trustCount||0}</Text></TouchableOpacity> : null}
                            {post.user_id !== session?.user?.id ? <TouchableOpacity style={styles.postActionButton} onPress={() => { setCoinTargetPost(post); setCoinAmount('50'); }}><Text style={styles.postActionText}>◉ Tip • 50</Text></TouchableOpacity> : null}
                            <TouchableOpacity style={styles.postActionButton} onPress={() => togglePostBookmark(post)}><Text style={styles.postActionText}>{bookmarkedPostIds.includes(post.id) ? '▣ Saved' : '♧ Save'}</Text></TouchableOpacity>
                          </View>
                          {post.user_id !== session?.user?.id ? <View style={{ flexDirection:'row', gap:14, marginTop:8 }}><TouchableOpacity onPress={() => showReportOptions(post.user_id, { postId: post.id })}><Text style={styles.badgeText}>Report</Text></TouchableOpacity><TouchableOpacity onPress={() => blockUser(post.user_id)}><Text style={styles.acceptDisabledText}>Block</Text></TouchableOpacity></View> : null}
                        </View>
                      ))}
                      {feedCategory === 'all' ? localNews.filter(item => (!searchText || (item.title + ' ' + (item.summary || '') + ' ' + (item.source_name || '')).toLowerCase().includes(searchText.toLowerCase()))).map(item => (
                        <View key={'all-news-' + (item.id || item.article_url)} style={styles.postCard}>
                          <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center'}}>
                            <Text style={{color:'#34D399',fontSize:10,fontWeight:'900',letterSpacing:0.8}}>BIHAR · LOCAL NEWS</Text>
                            <Text style={styles.badgeText}>{item.published_at ? new Date(item.published_at).toLocaleDateString('en-IN',{day:'numeric',month:'short'}) : 'Latest'}</Text>
                          </View>
                          <Text style={[styles.postTitle,{marginTop:10}]}>{cleanNewsText(item.title) || 'Local news update'}</Text>
                          {item.image_url ? <Image source={{uri:item.image_url}} style={[styles.feedImage,{marginTop:10}]} resizeMode="cover" /> : null}
                          {cleanNewsText(item.summary) ? <Text style={[styles.infoText,{marginTop:7}]}>{cleanNewsText(item.summary).slice(0,240)}{cleanNewsText(item.summary).length > 240 ? '…' : ''}</Text> : null}
                          <Text style={[styles.badgeText,{marginTop:10}]}>{cleanNewsText(item.source_name) || 'News source'} · {item.published_at ? new Date(item.published_at).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'}) : 'Recent'}</Text>
                          <TouchableOpacity style={[styles.acceptGlass,{marginTop:12,alignSelf:'flex-start'}]} onPress={() => setSelectedNewsArticle({...item,title:cleanNewsText(item.title),summary:cleanNewsText(item.summary),content:cleanNewsText(item.content),source_name:cleanNewsText(item.source_name)})}>
                            <Text style={styles.acceptText}>Read more ↓</Text>
                          </TouchableOpacity>
                        </View>
                      )) : null}
                    </>
                  ) : (
                    <>
                      <View style={styles.requestFilterHeader}>
                        <Text style={styles.requestFilterCaption}>FILTER REQUESTS</Text>
                        <Text style={styles.requestFilterCount}>{filteredRequests.length} shown</Text>
                      </View>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.requestFilterScroll}>
                        {requestCategoryOptions.map(category => {
                          const active = requestCategoryFilter === category;
                          const label = category === 'all' ? 'All' : category.replace(/[-_]/g, ' ').replace(/\b\w/g, char => char.toUpperCase());
                          return <TouchableOpacity key={category} onPress={() => setRequestCategoryFilter(category)} style={[styles.requestFilterPill, active && styles.requestFilterPillActive]}>
                            <Text style={[styles.requestFilterText, active && styles.requestFilterTextActive]}>{label}</Text>
                          </TouchableOpacity>;
                        })}
                      </ScrollView>
                      {milestone4Loading ? <ActivityIndicator color="#34D399" style={{ margin: 18 }} /> : null}
                      {!milestone4Loading && !filteredRequests.length ? <Text style={styles.emptyStateText}>{favorRequests.length ? 'No matching requests' : 'No requests yet'}</Text> : null}
                      {filteredRequests.filter(item => item && item.id).map(item => {
                        const isMine = item.requester_id === session?.user?.id;
                        const isAcceptedByMe = item.accepted_by === session?.user?.id;
                        const km = coords ? distanceKm(coords, { latitude: Number(item.latitude), longitude: Number(item.longitude) }) : null;
                        const canAccept = item.status === 'open' && !isMine && km !== null && km <= 10;
                        return (
                          <View key={item.id} style={styles.postCard}>
                            <View style={styles.authorRow}>
                              {item.requesterProfile?.avatar_url ? <Image source={{ uri: item.requesterProfile.avatar_url }} style={styles.avatar} /> : <View style={styles.avatarFallback}><Text style={styles.avatarInitial}>{(item.requesterProfile?.display_name || 'K').slice(0,1).toUpperCase()}</Text></View>}
                              <View style={styles.authorDetails}>
                                <Text style={styles.postAuthor}>{item.requesterProfile?.display_name || 'Karmic member'}</Text>
                                <Text style={styles.badgeText}>{reputationBadge(item.requesterProfile)} · {Number(item.requesterProfile?.overall_reputation_score || 0).toFixed(1)} ★</Text>
                              </View>
                              <Text style={styles.postDistance}>{km !== null ? km.toFixed(1) + ' km' : 'Nearby task'}</Text>
                            </View>
                            <View style={styles.scorePill}><Text style={styles.scoreText}>Body {Number(item.requesterProfile?.body_language_score || 0).toFixed(1)} · Style {Number(item.requesterProfile?.style_score || 0).toFixed(1)} · Reputation {Number(item.requesterProfile?.reputation_score || 0).toFixed(1)}</Text></View>
                            <Text style={styles.badgeText}>{item.status === 'open' ? 'OPEN' : 'IN PROGRESS'}{item.status === 'accepted' ? ' · 10 km verified' : ''}</Text>
                            <Text style={styles.postTitle}>{renderTaggedText(item.title)}</Text>
                            {item.description ? <Text style={styles.infoText}>{renderTaggedText(item.description)}</Text> : null}
                            <TouchableOpacity onPress={() => shareFavourRequest(item)} style={[styles.postActionButton,{alignSelf:'flex-start',marginTop:9}]}><Text style={styles.postActionText}>↗ Share favour · Invite</Text></TouchableOpacity>
                            <Text style={styles.postDate}>{new Date(item.created_at).toLocaleDateString()} · {new Date(item.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
                            {canAccept ? <TouchableOpacity style={styles.acceptGlass} onPress={() => acceptFavorRequest(item.id)} disabled={busy}><Text style={styles.acceptText}>Accept</Text></TouchableOpacity> : null}
                            {item.status === 'open' && !isMine && !canAccept ? <View style={[styles.acceptGlass, styles.acceptDisabled]}><Text style={styles.acceptDisabledText}>{km === null ? 'Location needed to accept' : 'Accept only within 10 km'}</Text></View> : null}
                            {(isMine || isAcceptedByMe) ? <TouchableOpacity style={styles.glassButton} onPress={() => openChat(item)}><Text style={styles.secondaryText}>Open chat</Text></TouchableOpacity> : null}
                            {(isMine || isAcceptedByMe) && item.status === 'accepted' ? (
                              <>
                                <Text style={styles.postDate}>Your confirmation: {isMine ? (item.requester_completed_at ? 'Done' : 'Pending') : (item.helper_completed_at ? 'Done' : 'Pending')}</Text>
                                {((isMine && !item.requester_completed_at) || (isAcceptedByMe && !item.helper_completed_at)) ? <TouchableOpacity style={styles.glassButton} onPress={() => completeFavorRequest(item.id)} disabled={busy}><Text style={styles.secondaryText}>Mark completed</Text></TouchableOpacity> : <Text style={styles.badgeText}>Waiting for other side to confirm</Text>}
                              </>
                            ) : null}
                            {(item.requester_id !== session?.user?.id || (item.accepted_by && item.accepted_by !== session?.user?.id)) ? <View style={{ flexDirection:'row', gap:14, marginTop:8 }}>
                              {item.requester_id !== session?.user?.id ? <><TouchableOpacity onPress={() => showReportOptions(item.requester_id, { requestId: item.id })}><Text style={styles.badgeText}>Report creator</Text></TouchableOpacity><TouchableOpacity onPress={() => blockUser(item.requester_id)}><Text style={styles.acceptDisabledText}>Block creator</Text></TouchableOpacity></> : null}
                              {item.accepted_by && item.accepted_by !== session?.user?.id ? <><TouchableOpacity onPress={() => showReportOptions(item.accepted_by, { requestId: item.id })}><Text style={styles.badgeText}>Report helper</Text></TouchableOpacity><TouchableOpacity onPress={() => blockUser(item.accepted_by)}><Text style={styles.acceptDisabledText}>Block helper</Text></TouchableOpacity></> : null}
                            </View> : null}
                          </View>
                        );
                      })}
                      {!milestone4Loading && filteredRequests.length === 0 ? <Text style={styles.requestEmpty}>No matching requests.</Text> : null}
                      {pendingRatings.length ? <View style={styles.reputationPanel}><Text style={styles.modalTitle}>Ratings due</Text>{pendingRatings.filter(task => task && task.id && task.requester_id).map(task => {
                        const ratedUserId = task.requester_id === session?.user?.id ? task.accepted_by : task.requester_id;
                        const requestForRating = task;
                        return <View key={task.id} style={{ marginTop:12 }}><Text style={styles.postTitle}>{task.title}</Text>{[{key:'bodyLanguage',label:'Body Language'},{key:'style',label:'Style'},{key:'reputation',label:'Reputation'}].map(category => <View key={category.key} style={{ marginTop:6 }}><Text style={styles.label}>{category.label}</Text><View style={{ flexDirection:'row' }}>{[1,2,3,4,5].map(star => <TouchableOpacity key={star} onPress={() => setRatingDraft(current => ({...current,[category.key]:star}))} style={{padding:5}}><Text style={{color:star<=ratingDraft[category.key]?'#34D399':'#858A95',fontSize:22}}>★</Text></TouchableOpacity>)}</View></View>)}<TouchableOpacity style={styles.acceptGlass} onPress={() => submitFavorRating(requestForRating)} disabled={busy}><Text style={styles.acceptText}>Submit rating</Text></TouchableOpacity></View>;
                      })}</View> : null}
                    </>
                  )}
                </>
              ) : viewMode === 'map' ? (
                <View style={styles.mapCard}>
                  <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginBottom:12}}><View><Text style={{color:'#F5F7FA',fontSize:21,fontWeight:'900'}}>Hyperlocal Radar</Text><Text style={{color:'#91A0AE',fontSize:11,marginTop:3}}>{favorRequests.filter(item=>item.status==='open' && coords && distanceKm(coords,{latitude:Number(item.latitude),longitude:Number(item.longitude)})<=radarZone).length} open favours • {nearbyMapItemCount} active pins within {radarZone} km</Text></View><TouchableOpacity onPress={enableLocation} style={{padding:10,borderRadius:16,borderWidth:1,borderColor:'#19365B'}}><Text style={{color:'#D6E4F2',fontSize:11,fontWeight:'800'}}>◎ Sync GPS</Text></TouchableOpacity></View>
                  <View style={{flexDirection:'row',gap:8,marginBottom:12}}>{[2,5,10].map(km=><TouchableOpacity key={km} onPress={()=>setRadarZone(km)} style={{flex:1,paddingVertical:10,borderRadius:18,alignItems:'center',backgroundColor:radarZone===km?'rgba(244,201,93,0.12)':'#0B1424',borderWidth:1,borderColor:radarZone===km?'#806A31':'#19365B'}}><Text style={{color:radarZone===km?'#F4C95D':'#91A0AE',fontWeight:'800',fontSize:11}}>{km} km zone</Text></TouchableOpacity>)}</View>
                  <View style={styles.mapFrame}>
                    <WebView originWhitelist={['*']} source={{ html: mapHtml }} javaScriptEnabled domStorageEnabled onMessage={handleMapMessage} style={styles.map} />
                  </View>
                  {selectedMapItem ? (
                    <View style={styles.mapPreviewCard}>
                      <View style={styles.mapPreviewTop}>
                        <View style={{flex:1}}>
                          <Text style={styles.mapPreviewName}>{selectedMapProfile?.display_name || 'Community member'}</Text>
                          <Text style={styles.mapPreviewMeta}>{selectedMapPin.type === 'request' ? (selectedMapItem.status === 'open' ? 'Request' : 'In progress') : 'Post'}{selectedMapDistance !== null ? ' · ' + (selectedMapDistance <= 10 ? 'within 10 km' : selectedMapDistance.toFixed(1) + ' km away') : ' · Distance unavailable'}</Text>
                        </View>
                        <TouchableOpacity onPress={() => setSelectedMapPin(null)} style={styles.mapPreviewClose}><Text style={styles.mapPreviewCloseText}>×</Text></TouchableOpacity>
                      </View>
                      <Text style={styles.mapPreviewTitle}>{selectedMapItem.title || (selectedMapPin.type === 'request' ? 'Local request' : 'Community post')}</Text>
                      {selectedMapPin.type === 'request' ? <Text style={{color:'#F4C95D',fontSize:11,fontWeight:'900',marginTop:6}}>◉ Reward · {Number(selectedMapItem.tip_amount || 0).toLocaleString('en-IN')} coins</Text> : null}
                      {selectedMapItem.description ? <Text style={styles.mapPreviewDescription} numberOfLines={2}>{selectedMapItem.description}</Text> : null}
                      <View style={styles.mapReputationRow}>
                        <Text style={styles.mapReputationChip}>Body Language {Number(selectedMapProfile?.body_language_score || 0).toFixed(1)}</Text>
                        <Text style={styles.mapReputationChip}>Style {Number(selectedMapProfile?.style_score || 0).toFixed(1)}</Text>
                        <Text style={styles.mapReputationChip}>Reputation {Number(selectedMapProfile?.reputation_score || 0).toFixed(1)}</Text>
                        <Text style={styles.mapReputationBadge}>{reputationBadge(selectedMapProfile)}</Text>
                      </View>
                      {selectedMapPin.type === 'request' ? (
                        selectedMapItem.status === 'open' && selectedMapItem.requester_id !== session?.user?.id ? (
                          <TouchableOpacity style={[styles.mapPreviewAction, (selectedMapDistance === null || selectedMapDistance > 10 || busy) && styles.mapPreviewActionDisabled]} disabled={selectedMapDistance === null || selectedMapDistance > 10 || busy} onPress={() => acceptFavorRequest(selectedMapItem.id)}><Text style={styles.mapPreviewActionText}>{selectedMapDistance === null ? 'Location needed' : selectedMapDistance > 10 ? 'Accept within 10 km' : 'Accept'}</Text></TouchableOpacity>
                        ) : selectedMapItem.status === 'accepted' && (selectedMapItem.requester_id === session?.user?.id || selectedMapItem.accepted_by === session?.user?.id) ? (
                          <TouchableOpacity style={styles.mapPreviewAction} onPress={() => openChat(selectedMapItem)}><Text style={styles.mapPreviewActionText}>Open chat</Text></TouchableOpacity>
                        ) : null
                      ) : null}
                      {((selectedMapPin.type === 'request' ? selectedMapItem.requester_id : selectedMapItem.user_id) !== session?.user?.id) ? (
                        <View style={styles.mapSafetyActions}>
                          <TouchableOpacity onPress={() => showReportOptions(selectedMapPin.type === 'request' ? selectedMapItem.requester_id : selectedMapItem.user_id, selectedMapPin.type === 'request' ? { requestId: selectedMapItem.id } : { postId: selectedMapItem.id })}>
                            <Text style={styles.mapReputationBadge}>Report</Text>
                          </TouchableOpacity>
                          <TouchableOpacity onPress={() => blockUser(selectedMapPin.type === 'request' ? selectedMapItem.requester_id : selectedMapItem.user_id)}>
                            <Text style={styles.mapSafetyText}>Block</Text>
                          </TouchableOpacity>
                        </View>
                      ) : null}
                    </View>
                  ) : <Text style={styles.mapHint}>{!coords ? 'Enable location to see nearby posts and requests' : feedLoading || milestone4Loading ? 'Loading nearby pins…' : nearbyMapItemCount ? 'Tap a pin to preview details' : 'No nearby posts or requests yet'}</Text>}
                </View>
              ) : viewMode === 'chat' ? (
                <ChatScreen requests={favorRequests} previews={chatPreviews} currentUserId={session?.user?.id} onOpenChat={openChat} loading={chatLoading || milestone4Loading} />
              ) : viewMode === 'studio' ? (
                <KarmicVideoStudio supabase={supabase} />
              ) : viewMode === 'alerts' ? (
                <AlertsScreen notifications={notifications} loading={notificationsLoading} onOpen={openNotification} onMarkRead={async()=>{try{const {error}=await supabase.from('in_app_notifications').update({read_at:new Date().toISOString()}).eq('user_id',session.user.id).is('read_at',null);if(error)throw error;await loadNotifications(session.user.id);}catch(error){Alert.alert('Alerts update nahi hue',error.message);}}} />
              ) : (
                <ProfileScreen publicId={profilePublicId} profileName={profileName} handle={profileHandle || session?.user?.email?.split('@')[0]} avatarUrl={profileAvatarUrl} coverUrl={profileCoverUrl} bio={profileBio} area={profileArea} reputation={profileReputation} trustCount={profileTrustCount} walletBalance={walletBalance} monthlyCoinsRemaining={monthlyCoinsRemaining} skills={profileSkills} interests={profileInterests} badges={profileBadges} completedCount={profileActivity.completedCount} posts={posts.filter(p=>p.user_id===session?.user?.id)} requests={favorRequests.filter(p=>p.requester_id===session?.user?.id)} savedPosts={posts.filter(p=>bookmarkedPostIds.includes(p.id))} tab={profileTab} onTab={setProfileTab} onEdit={()=>{setProfileVisible(true);beginProfileEdit();}} onChooseAvatar={()=>{beginProfileEdit();setProfileVisible(true);chooseProfileImage('avatar');}} onChooseCover={()=>{beginProfileEdit();setProfileVisible(true);chooseProfileImage('cover');}} onWallet={()=>{setWalletVisible(true);loadWallet().catch(e=>Alert.alert('Wallet load nahi hua',e.message));}} onSignOut={signOut} onLike={togglePostLike} onShare={sharePost} onTip={post=>{setCoinTargetPost(post);setCoinAmount('50');}} onBookmark={togglePostBookmark} onOpenMedia={setMediaViewerPost} />
              )}
            </View>


          )}

        </ScrollView>
        {screen === 'home' && viewMode === 'feed' ? (
          <TouchableOpacity style={styles.floatingPlus} onPress={() => setCreateVisible(true)} activeOpacity={0.85}>
            <Text style={styles.floatingPlusText}>＋</Text>
          </TouchableOpacity>
        ) : null}
        {screen === 'home' ? (
          <View style={styles.bottomNav}>
            <TouchableOpacity style={styles.navButton} onPress={() => { Keyboard.dismiss(); setSearchOpen(false); setSearchText(''); setViewMode('feed'); }}><Text style={[styles.navIcon, viewMode === 'feed' && styles.navSelected]}>⌂</Text><Text style={[styles.navLabel, viewMode === 'feed' && styles.navSelected]}>Feed</Text></TouchableOpacity>
            <TouchableOpacity style={styles.navButton} onPress={() => { Keyboard.dismiss(); setSearchOpen(false); setSearchText(''); setSelectedMapPin(null); setViewMode('map'); loadFeed(); loadMilestone4(); }}><Text style={[styles.navIcon, viewMode === 'map' && styles.navSelected]}>⌖</Text><Text style={[styles.navLabel, viewMode === 'map' && styles.navSelected]}>Radar</Text></TouchableOpacity>
            <TouchableOpacity style={styles.navButton} onPress={() => {Keyboard.dismiss();setSearchOpen(false);setSearchText('');setViewMode('chat');loadMilestone4();}}><View><Text style={[styles.navIcon, viewMode === 'chat' && styles.navSelected]}>▢</Text>{unreadChatCount>0?<View style={{position:'absolute',right:-9,top:-5,minWidth:16,height:16,borderRadius:9,backgroundColor:'#F4C95D',alignItems:'center',justifyContent:'center',paddingHorizontal:3}}><Text style={{fontSize:9,color:'#17130A',fontWeight:'900'}}>{unreadChatCount}</Text></View>:null}</View><Text style={[styles.navLabel, viewMode === 'chat' && styles.navSelected]}>Chat</Text></TouchableOpacity>
            <TouchableOpacity style={styles.navButton} onPress={() => {Keyboard.dismiss();setSearchOpen(false);setSearchText('');setViewMode('alerts');loadNotifications();}}><View><Text style={[styles.navIcon, viewMode === 'alerts' && styles.navSelected]}>♧</Text>{unreadAlertCount>0?<View style={{position:'absolute',right:-9,top:-5,minWidth:16,height:16,borderRadius:9,backgroundColor:'#F4C95D',alignItems:'center',justifyContent:'center',paddingHorizontal:3}}><Text style={{fontSize:9,color:'#17130A',fontWeight:'900'}}>{unreadAlertCount}</Text></View>:null}</View><Text style={[styles.navLabel, viewMode === 'alerts' && styles.navSelected]}>Alerts</Text></TouchableOpacity>
            <TouchableOpacity style={styles.navButton} onPress={() => {Keyboard.dismiss();setSearchOpen(false);setSearchText('');setViewMode('studio');}}><Text style={[styles.navIcon, viewMode === 'studio' && styles.navSelected]}>✦</Text><Text style={[styles.navLabel, viewMode === 'studio' && styles.navSelected]}>Studio</Text></TouchableOpacity>
            <TouchableOpacity style={styles.navButton} onPress={() => {Keyboard.dismiss();setSearchOpen(false);setSearchText('');setViewMode('profile');loadProfileSummary();}}><Text style={[styles.navIcon, viewMode === 'profile' && styles.navSelected]}>◉</Text><Text style={[styles.navLabel, viewMode === 'profile' && styles.navSelected]}>Profile</Text></TouchableOpacity>
          </View>
        ) : null}

        <Modal visible={!!publicProfile} transparent animationType="slide" onRequestClose={() => setPublicProfile(null)}>
          <View style={styles.modalBackdrop}><View style={[styles.modalSheet,{maxHeight:'92%'}]}>
            <View style={styles.modalHeadingRow}>
              <View><Text style={styles.modalEyebrow}>KARMIC MEMBER</Text><Text style={styles.modalTitle}>Public Profile</Text></View>
              <TouchableOpacity onPress={() => setPublicProfile(null)} style={styles.closeButton}><Text style={styles.closeText}>×</Text></TouchableOpacity>
            </View>
            {publicProfileLoading ? <ActivityIndicator color="#34D399" style={{margin:20}}/> : publicProfile ? <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{paddingBottom:24}}>
              {publicProfile.cover_url ? <Image source={{uri:publicProfile.cover_url}} style={{width:'100%',height:120,borderRadius:16}} resizeMode="cover"/> : null}
              <View style={{flexDirection:'row',alignItems:'center',gap:12,marginTop:14}}>
                {publicProfile.avatar_url ? <Image source={{uri:publicProfile.avatar_url}} style={{width:64,height:64,borderRadius:32}}/> : <View style={{width:64,height:64,borderRadius:32,backgroundColor:'rgba(52,211,153,.15)',alignItems:'center',justifyContent:'center'}}><Text style={{color:'#34D399',fontSize:25,fontWeight:'900'}}>{(publicProfile.display_name||'K').slice(0,1).toUpperCase()}</Text></View>}
                <View style={{flex:1}}><Text style={{color:'#F5F7FA',fontSize:20,fontWeight:'900'}}>{publicProfile.display_name||'Karmic member'}</Text><Text style={{color:'#34D399',fontSize:12,marginTop:3}}>@{publicProfile.handle||'karmic.member'}</Text><Text style={{color:'#F4C95D',fontSize:12,fontWeight:'800',marginTop:3}}>{publicProfile.public_id}</Text></View>
              </View>
              <Text style={{color:'#A7B1BC',fontSize:12,marginTop:10}}>⌖ {publicProfile.location_label||'Area not shared'}</Text>
              {!!publicProfile.bio && <Text style={{color:'#D8E2E8',fontSize:13,lineHeight:20,marginTop:10}}>{publicProfile.bio}</Text>}
              <Text style={{color:'#34D399',fontSize:12,fontWeight:'800',marginTop:10}}>✦ {publicProfile.trustCount||0} Trust Points · ★ {Number(publicProfile.reputation?.overall_reputation_score||0).toFixed(1)} Reputation</Text>
              <View style={{flexDirection:'row',gap:8,marginTop:14,marginBottom:18}}>
                {trustRequestStatus === 'received_pending' ? <>
                  <TouchableOpacity style={[styles.primaryButton,{flex:1,marginTop:0}]} onPress={()=>respondToTrustRequest(true)} disabled={busy}><Text style={styles.primaryText}>Accept Trust</Text></TouchableOpacity>
                  <TouchableOpacity style={[styles.glassButton,{flex:1,marginTop:0}]} onPress={()=>respondToTrustRequest(false)} disabled={busy}><Text style={styles.secondaryText}>Decline</Text></TouchableOpacity>
                </> : trustRequestStatus?.endsWith('accepted') ? <TouchableOpacity style={[styles.primaryButton,{flex:1,marginTop:0}]} onPress={()=>openDirectChat(publicProfile)}><Text style={styles.primaryText}>Open Chat</Text></TouchableOpacity>
                : <TouchableOpacity style={[styles.primaryButton,{flex:1,marginTop:0}]} onPress={()=>requestTrustConnection(publicProfile.id)} disabled={trustRequestStatus?.endsWith('pending')||busy}><Text style={styles.primaryText}>{trustRequestStatus?.endsWith('pending')?'Trust Request Sent':'✦ Send Trust Request'}</Text></TouchableOpacity>}
              </View>
              <Text style={{color:'#F5F7FA',fontSize:16,fontWeight:'900',marginBottom:10}}>Public Posts · {publicProfilePosts.length}</Text>
              {publicProfilePosts.length ? publicProfilePosts.map(post=><View key={post.id} style={styles.postCard}>
                <Text style={styles.postTitle}>{post.title||'Community post'}</Text>
                {!!post.description && <Text style={[styles.infoText,{marginTop:7}]}>{post.description}</Text>}
                {post.media_type==='image' && post.media_url ? <TouchableOpacity onPress={()=>setMediaViewerPost(post)}><Image source={{uri:post.media_url}} style={styles.feedImage} resizeMode="cover"/></TouchableOpacity>:null}
                {post.media_type==='video' && post.media_url ? <TouchableOpacity style={styles.videoCard} onPress={()=>setMediaViewerPost(post)}><Text style={styles.videoText}>▶ Watch video</Text></TouchableOpacity>:null}
                <Text style={styles.postDate}>{new Date(post.created_at).toLocaleDateString('en-IN')}</Text>
              </View>) : <Text style={styles.emptyStateText}>Abhi koi public post nahi hai.</Text>}
            </ScrollView> : null}
          </View></View>
        </Modal>
        <Modal visible={directChatVisible} transparent animationType="slide" onRequestClose={()=>setDirectChatVisible(false)}>
          <KeyboardAvoidingView style={styles.modalKeyboard} behavior={Platform.OS==='ios'?'padding':'height'}>
            <View style={styles.modalBackdrop}><View style={[styles.modalSheet,{height:'82%'}]}>
              <View style={styles.modalHeadingRow}><View><Text style={styles.modalEyebrow}>TRUSTED CONNECTION</Text><Text style={styles.modalTitle}>{directPartner?.display_name||'Private Chat'}</Text></View><TouchableOpacity onPress={()=>setDirectChatVisible(false)} style={styles.closeButton}><Text style={styles.closeText}>×</Text></TouchableOpacity></View>
              {directChatLoading ? <ActivityIndicator color="#34D399" style={{margin:20}}/> : <ScrollView style={{flex:1}} contentContainerStyle={{paddingBottom:14}}>
                {directMessages.map(message=><View key={message.id} style={[styles.chatBubble,message.sender_id===session?.user?.id&&styles.chatBubbleMine]}><Text style={{color:'#F5F7FA',fontSize:14,lineHeight:20}}>{message.body}</Text><Text style={{color:'#91A0AE',fontSize:9,marginTop:5}}>{new Date(message.created_at).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'})}</Text></View>)}
                {!directMessages.length ? <Text style={styles.emptyStateText}>Trust accept ho gaya. Pehla message bhejein.</Text>:null}
              </ScrollView>}
              <View style={styles.chatComposer}><TextInput value={directDraft} onChangeText={setDirectDraft} placeholder="Write a message..." placeholderTextColor="#8995A2" style={[styles.chatInput,{flex:1}]} multiline/><TouchableOpacity onPress={sendDirectMessage} disabled={busy||!directDraft.trim()} style={[styles.primaryButton,{marginTop:0,paddingHorizontal:17,opacity:busy||!directDraft.trim()?0.5:1}]}><Text style={styles.primaryText}>Send</Text></TouchableOpacity></View>
            </View></View>
          </KeyboardAvoidingView>
        </Modal>
        <Modal visible={createVisible} transparent animationType="slide" onRequestClose={closeCreateModal}>
          <KeyboardAvoidingView style={styles.modalKeyboard} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={Platform.OS === 'android' ? (StatusBar.currentHeight || 0) : 0}>
          <View style={styles.modalBackdrop}>
            <View style={styles.modalSheet}>
              <View style={styles.modalHeadingRow}>
                <View><Text style={styles.modalEyebrow}>KARMIC</Text><Text style={styles.modalTitle}>{createMode === 'post' ? 'Create a post' : 'Ask for a favour'}</Text></View>
                <TouchableOpacity onPress={closeCreateModal} style={styles.closeButton}><Text style={styles.closeText}>×</Text></TouchableOpacity>
              </View>
              <View style={styles.createModeSwitch}>
                <TouchableOpacity style={[styles.createModeTab, createMode === 'post' && styles.createModeTabActive]} onPress={() => setCreateMode('post')}>
                  <Text style={[styles.createModeText, createMode === 'post' && styles.createModeTextActive]}>Post</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.createModeTab, createMode === 'request' && styles.createModeTabActive]} onPress={() => setCreateMode('request')}>
                  <Text style={[styles.createModeText, createMode === 'request' && styles.createModeTextActive]}>Ask for a favour</Text>
                </TouchableOpacity>
              </View>
              <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'} automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 22 }}>
                {createMode === 'post' ? (
                  <>
                    <TextInput value={postTitle} onChangeText={setPostTitle} placeholder="Add a title (optional)" placeholderTextColor="#77808f" style={styles.input} maxLength={110} />
                    <TextInput value={postDescription} onChangeText={setPostDescription} placeholder="What's happening around you?" placeholderTextColor="#77808f" style={[styles.input, styles.multiline]} multiline />
                    <TextInput value={postCategory} onChangeText={setPostCategory} placeholder="Category" placeholderTextColor="#77808f" style={styles.input} maxLength={30} />
                    <TouchableOpacity style={styles.glassButton} onPress={choosePostMedia} disabled={busy}><Text style={styles.secondaryText}>＋ Add photo or video</Text></TouchableOpacity>
                    <TouchableOpacity style={styles.glassButton} onPress={recordPostVideo} disabled={busy}><Text style={styles.secondaryText}>● Record a video (up to 60 sec)</Text></TouchableOpacity>
                    {postMedia ? <Text style={styles.infoText}>Selected: {postMedia.fileName || postMedia.mediaType}{postMedia.isRecorded ? ' · recorded' : ''}</Text> : null}
                    <Text style={{color:'#8995A2',fontSize:11,marginTop:4,marginBottom:8}}>Location optional · nearby posts ke liye location on kar sakte hain.</Text>
                    <TouchableOpacity style={styles.primaryButton} onPress={createPost} disabled={busy}>
                      {busy ? <ActivityIndicator color="#0B0E14" /> : <Text style={styles.primaryText}>Publish post</Text>}
                    </TouchableOpacity>
                  </>
                ) : (
                  <>
                    <TextInput value={requestTitle} onChangeText={setRequestTitle} placeholder="What favour do you need?" placeholderTextColor="#77808f" style={styles.input} maxLength={120} />
                    <TextInput value={requestDescription} onChangeText={setRequestDescription} placeholder="Add details (optional)" placeholderTextColor="#77808f" style={[styles.input, styles.multiline]} multiline />
                    <TextInput value={requestCategory} onChangeText={setRequestCategory} placeholder="Category" placeholderTextColor="#77808f" style={styles.input} maxLength={40} />
                    <Text style={{color:'#F4C95D',fontSize:11,marginTop:2,marginBottom:7}}>Location required · nearby helpers ko request dikhane ke liye.</Text>
                    <TouchableOpacity style={styles.glassButton} onPress={enableLocation} disabled={busy}><Text style={styles.secondaryText}>◎ {coords ? 'Location ready' : 'Enable location (required)'}</Text></TouchableOpacity>
                    <TouchableOpacity style={styles.primaryButton} onPress={submitFavorRequest} disabled={busy}>
                      {busy ? <ActivityIndicator color="#0B0E14" /> : <Text style={styles.primaryText}>Send request</Text>}
                    </TouchableOpacity>
                  </>
                )}
              </ScrollView>
            </View>
          </View>
        </KeyboardAvoidingView>
        </Modal>
        <Modal visible={!!chatRequest} transparent animationType="slide" onRequestClose={() => setChatRequest(null)}>
          <KeyboardAvoidingView style={styles.modalKeyboard} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={Platform.OS === 'android' ? (StatusBar.currentHeight || 0) : 0}>
          <View style={styles.modalBackdrop}><View style={styles.modalSheet}>
            <View style={styles.modalHeadingRow}><View><Text style={styles.modalEyebrow}>KARMIC CHAT</Text><Text style={styles.modalTitle}>{chatRequest?.title || 'Task coordination'}</Text></View><TouchableOpacity onPress={() => setChatRequest(null)} style={styles.closeButton}><Text style={styles.closeText}>×</Text></TouchableOpacity></View>
            <View style={styles.chatStatusStrip}>
              <View style={styles.chatStatusDot} />
              <Text style={styles.chatStatusText}>
                {chatRequest?.status === 'completed'
                  ? 'Completed'
                  : ((chatRequest?.requester_id === session?.user?.id && chatRequest?.requester_completed_at) || (chatRequest?.accepted_by === session?.user?.id && chatRequest?.helper_completed_at))
                    ? 'Your confirmation saved · Waiting for the other side'
                    : (chatRequest?.requester_completed_at || chatRequest?.helper_completed_at)
                      ? 'Partner confirmed · Your confirmation pending'
                      : 'Accepted · Waiting for both-side completion'}
              </Text>
            </View>
            <ScrollView style={{ maxHeight:340 }} keyboardShouldPersistTaps="handled">
              {chatMessages.map(message => <View key={message.id} style={[styles.chatBubble, message.sender_id === session?.user?.id && styles.chatBubbleMine]}><Text style={styles.infoText}>{message.body}</Text><Text style={styles.postDate}>{new Date(message.created_at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}</Text></View>)}
              {chatLoading ? <ActivityIndicator color="#34D399" style={{ margin: 14 }} /> : !chatMessages.length ? <Text style={styles.emptyStateText}>No messages yet</Text> : null}
            </ScrollView>
            {!!chatRequest && chatRequest.status !== 'completed' ? <View style={styles.chatComposer}>
              <TextInput value={chatDraft} onChangeText={setChatDraft} placeholder="Write a message..." placeholderTextColor="#77808f" style={[styles.chatInput,{flex:1}]} />
              <TouchableOpacity style={styles.acceptGlass} onPress={sendChatMessage} disabled={busy || !chatDraft.trim()}><Text style={styles.acceptText}>Send</Text></TouchableOpacity>
            </View> : null}
            {!!chatRequest && chatRequest.status === 'accepted' && ((chatRequest.requester_id === session?.user?.id && !chatRequest.requester_completed_at) || (chatRequest.accepted_by === session?.user?.id && !chatRequest.helper_completed_at)) ? <TouchableOpacity style={styles.glassButton} onPress={() => completeFavorRequest(chatRequest.id)} disabled={busy}><Text style={styles.secondaryText}>Mark task completed</Text></TouchableOpacity> : null}
          </View></View>
        </KeyboardAvoidingView>
        </Modal>
        <Modal visible={notificationsVisible} transparent animationType="slide" onRequestClose={() => setNotificationsVisible(false)}>
          <View style={styles.modalBackdrop}><View style={styles.modalSheet}>
            <View style={styles.modalHeadingRow}><View><Text style={styles.modalEyebrow}>UPDATES</Text><Text style={styles.modalTitle}>Notifications</Text></View><TouchableOpacity onPress={() => setNotificationsVisible(false)} style={styles.closeButton}><Text style={styles.closeText}>×</Text></TouchableOpacity></View>
            <ScrollView style={{ maxHeight:420 }}>
              {notificationsLoading ? <ActivityIndicator color="#34D399" style={{ margin: 14 }} /> : null}
              {!notificationsLoading && !notifications.length ? <Text style={styles.emptyStateText}>No notifications yet</Text> : null}
              {!notificationsLoading ? notifications.map(item => (
                <TouchableOpacity key={item.id} style={[styles.notificationRow, !item.read_at && styles.notificationUnread]} onPress={() => openNotification(item)}>
                  <View style={{flex:1}}>
                    <Text style={styles.postTitle}>{item.title}</Text>
                    <Text style={styles.infoText}>{item.body}</Text>
                    <Text style={styles.postDate}>{new Date(item.created_at).toLocaleString()} · Tap to open</Text>
                  </View>
                  {!item.read_at ? <View style={styles.unreadDot} /> : null}
                </TouchableOpacity>
              )) : null}
            </ScrollView>
          </View></View>
        </Modal>
        <Modal visible={profileVisible} transparent animationType="slide" onRequestClose={() => setProfileVisible(false)}>
          <KeyboardAvoidingView style={styles.modalKeyboard} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={Platform.OS === 'android' ? (StatusBar.currentHeight || 0) : 0}>
          <View style={styles.modalBackdrop}>
            <View style={styles.modalSheet}>
              <View style={styles.modalHeadingRow}>
                <View><Text style={styles.modalEyebrow}>KARMIC PROFILE</Text><Text style={styles.modalTitle}>Your profile</Text></View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  {!profileEditing ? <TouchableOpacity onPress={beginProfileEdit} style={styles.profileEditButton}><Text style={styles.profileEditButtonText}>Edit profile</Text></TouchableOpacity> : null}
                  <TouchableOpacity onPress={() => { setProfileEditing(false); setProfileVisible(false); }} style={styles.closeButton}><Text style={styles.closeText}>×</Text></TouchableOpacity>
                </View>
              </View>
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 8 }}>
                <View style={styles.profileIdentity}>
                  <View style={styles.profileAvatar}><Text style={styles.profileAvatarText}>{(profileName || 'K').trim().charAt(0).toUpperCase()}</Text></View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.profileName}>{profileName || 'Community member'}</Text>
                    <Text style={styles.profileId}>ID · {session?.user?.id ? session.user.id.slice(0, 8).toUpperCase() : '—'}</Text>
                  </View>
                </View>
                <View style={styles.profileDetailsCard}>
                  {profileEditing ? (
                    <>
                      <Text style={styles.profileFieldLabel}>DISPLAY NAME</Text>
                      <TextInput value={profileDraft.displayName} onChangeText={value => setProfileDraft(current => ({ ...current, displayName: value }))} placeholder="Your display name" placeholderTextColor="#77808f" style={styles.profileFieldInput} maxLength={40} />
                      <Text style={styles.profileFieldLabel}>PROFILE HANDLE</Text>
                      <TextInput value={profileDraft.handle} onChangeText={value => setProfileDraft(current => ({ ...current, handle: value }))} placeholder="your.handle" placeholderTextColor="#77808f" style={styles.profileFieldInput} maxLength={24} autoCapitalize="none" />
                      <Text style={styles.profileFieldLabel}>PROFILE PHOTO</Text>
                      <TouchableOpacity style={styles.glassButton} onPress={() => chooseProfileImage('avatar')} disabled={busy}>
                        <Text style={styles.secondaryText}>{profileDraft.avatarUrl ? '✓ Profile photo selected · Change photo' : '＋ Choose profile photo from gallery'}</Text>
                      </TouchableOpacity>
                      {profileDraft.avatarUrl ? <Image source={{uri:profileDraft.avatarUrl}} style={{width:76,height:76,borderRadius:40,marginBottom:12,borderWidth:2,borderColor:'#34D399'}} /> : null}
                      <Text style={styles.profileFieldLabel}>COVER PHOTO</Text>
                      <TouchableOpacity style={styles.glassButton} onPress={() => chooseProfileImage('cover')} disabled={busy}>
                        <Text style={styles.secondaryText}>{profileDraft.coverUrl ? '✓ Cover photo selected · Change cover' : '＋ Choose cover photo from gallery'}</Text>
                      </TouchableOpacity>
                      {profileDraft.coverUrl ? <Image source={{uri:profileDraft.coverUrl}} style={{width:'100%',height:100,borderRadius:12,marginBottom:12}} resizeMode="cover" /> : null}
                      <Text style={styles.profileFieldLabel}>BIO · UP TO 160 CHARACTERS</Text>
                      <TextInput value={profileDraft.bio} onChangeText={value => setProfileDraft(current => ({ ...current, bio: value }))} placeholder="A little about you..." placeholderTextColor="#77808f" style={[styles.profileFieldInput, styles.multiline]} multiline maxLength={160} />
                      <Text style={styles.profileFieldLabel}>LOCATION / AREA LABEL</Text>
                      <TextInput value={profileDraft.area} onChangeText={value => setProfileDraft(current => ({ ...current, area: value }))} placeholder="e.g. Boring Road, Patna" placeholderTextColor="#77808f" style={styles.profileFieldInput} maxLength={60} />
                      <Text style={styles.profileFieldLabel}>SKILLS · COMMA SEPARATED</Text>
                      <TextInput value={profileDraft.skills} onChangeText={value => setProfileDraft(current => ({ ...current, skills: value }))} placeholder="Cooking, tutoring, repairs" placeholderTextColor="#77808f" style={styles.profileFieldInput} />
                      <Text style={styles.profileFieldLabel}>INTERESTS · COMMA SEPARATED</Text>
                      <TextInput value={profileDraft.interests} onChangeText={value => setProfileDraft(current => ({ ...current, interests: value }))} placeholder="Sports, reading, volunteering" placeholderTextColor="#77808f" style={styles.profileFieldInput} />
                      <Text style={styles.profileFieldLabel}>BADGES · COMMA SEPARATED</Text>
                      <TextInput value={profileDraft.badges} onChangeText={value => setProfileDraft(current => ({ ...current, badges: value }))} placeholder="Community helper, Early member" placeholderTextColor="#77808f" style={styles.profileFieldInput} />
                      <View style={{ flexDirection: 'row', gap: 9, marginTop: 12 }}>
                        <TouchableOpacity style={[styles.glassButton, { flex: 1 }]} onPress={() => setProfileEditing(false)} disabled={busy}><Text style={styles.secondaryText}>Cancel</Text></TouchableOpacity>
                        <TouchableOpacity style={[styles.primaryButton, { flex: 1 }]} onPress={saveProfile} disabled={busy}>
                          {busy ? <ActivityIndicator color="#0B0E14" /> : <Text style={styles.primaryText}>Save profile</Text>}
                        </TouchableOpacity>
                      </View>
                    </>
                  ) : (
                    <>
                      {profileBio ? <Text style={styles.profileBio}>{profileBio}</Text> : <Text style={styles.profileBio}>Add a short bio to introduce yourself.</Text>}
                      {profileArea ? <Text style={styles.profileAreaText}>⌖ {profileArea}</Text> : null}
                      <View style={styles.profileTagSection}>
                        <Text style={styles.profileFieldLabel}>SKILLS</Text>
                        <View style={styles.profileTagWrap}>{profileSkills.length ? profileSkills.map((tag, index) => <View key={'skill-' + index} style={styles.profileTag}><Text style={styles.profileTagText}>{tag}</Text></View>) : <Text style={styles.profileHistoryEmpty}>Not added yet</Text>}</View>
                      </View>
                      <View style={styles.profileTagSection}>
                        <Text style={styles.profileFieldLabel}>INTERESTS</Text>
                        <View style={styles.profileTagWrap}>{profileInterests.length ? profileInterests.map((tag, index) => <View key={'interest-' + index} style={styles.profileTag}><Text style={styles.profileTagText}>{tag}</Text></View>) : <Text style={styles.profileHistoryEmpty}>Not added yet</Text>}</View>
                      </View>
                      <View style={styles.profileTagSection}>
                        <Text style={styles.profileFieldLabel}>BADGES</Text>
                        <View style={styles.profileTagWrap}>{profileBadges.length ? profileBadges.map((tag, index) => <View key={'badge-' + index} style={styles.profileTag}><Text style={styles.profileTagText}>{tag}</Text></View>) : <Text style={styles.profileHistoryEmpty}>Not added yet</Text>}</View>
                      </View>
                    </>
                  )}
                </View>
                <View style={styles.profileScoreCard}>
                  <View style={styles.profileScoreTop}>
                    <View><Text style={styles.profileSectionLabel}>OVERALL RATING</Text><Text style={styles.reputationHeadline}>{Number(profileReputation?.overall_reputation_score || 0).toFixed(1)} <Text style={styles.profileOutOf}>/ 5 ★</Text></Text></View>
                    <Text style={styles.profileBadge}>{reputationBadge(profileReputation)}</Text>
                  </View>
                  <View style={styles.profileCategoryRow}>
                    <View style={styles.profileCategoryPill}><Text style={styles.profileCategoryLabel}>Body Language</Text><Text style={styles.profileCategoryScore}>{Number(profileReputation?.body_language_score || 0).toFixed(1)}</Text></View>
                    <View style={styles.profileCategoryPill}><Text style={styles.profileCategoryLabel}>Style</Text><Text style={styles.profileCategoryScore}>{Number(profileReputation?.style_score || 0).toFixed(1)}</Text></View>
                    <View style={styles.profileCategoryPill}><Text style={styles.profileCategoryLabel}>Reputation</Text><Text style={styles.profileCategoryScore}>{Number(profileReputation?.reputation_score || 0).toFixed(1)}</Text></View>
                  </View>
                  <Text style={styles.profileRatingsCount}>{profileReputation?.rating_count || 0} ratings received</Text>
                </View>
                <View style={styles.profileActivityRow}>
                  <View style={styles.profileActivityPill}><Text style={styles.profileActivityValue}>{profileActivity.completedCount}</Text><Text style={styles.profileActivityLabel}>Completed tasks</Text></View>
                  <View style={styles.profileActivityPill}><Text style={styles.profileActivityValue}>{profileReputation?.rating_count || 0}</Text><Text style={styles.profileActivityLabel}>Ratings received</Text></View>
                </View>
                <View style={styles.profileHistory}>
                  <Text style={styles.profileHistoryTitle}>Recent activity</Text>
                  {profileActivity.recent.length ? profileActivity.recent.map(item => (
                    <View key={item.id} style={styles.profileHistoryItem}>
                      <View style={styles.profileHistoryDot} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.profileHistoryName} numberOfLines={1}>{item.title || 'Completed favour'}</Text>
                        <Text style={styles.profileHistoryDate}>{item.completed_at ? new Date(item.completed_at).toLocaleDateString() : 'Completed'}</Text>
                      </View>
                      <Text style={styles.profileHistoryStatus}>Completed</Text>
                    </View>
                  )) : <Text style={styles.profileHistoryEmpty}>No completed activity yet.</Text>}
                </View>
                <TouchableOpacity style={styles.glassButton} onPress={enableLocation} disabled={busy}><Text style={styles.secondaryText}>◎ {locationText}</Text></TouchableOpacity>
                <TouchableOpacity style={styles.primaryButton} onPress={() => { setProfileVisible(false); signOut(); }} disabled={busy}><Text style={styles.primaryText}>Sign out</Text></TouchableOpacity>
              </ScrollView>
            </View>
          </View>
        </KeyboardAvoidingView>
        </Modal>
      </KeyboardAvoidingView>
        <Modal visible={!!mediaViewerPost} transparent animationType="fade" onRequestClose={() => setMediaViewerPost(null)}>
          <View style={styles.mediaViewerRoot}>
            <TouchableOpacity style={styles.mediaViewerClose} onPress={() => setMediaViewerPost(null)}><Text style={styles.closeText}>×</Text></TouchableOpacity>
            {mediaViewerPost?.media_type === 'image' ? (
              <Image source={{ uri: mediaViewerPost.media_url }} style={styles.mediaViewerImage} resizeMode="contain" />
            ) : mediaViewerPost?.media_type === 'video' ? (
              <WebView
                style={styles.mediaViewerVideo}
                originWhitelist={['*']}
                javaScriptEnabled={false}
                mediaPlaybackRequiresUserAction={false}
                source={{ html: '<html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;background:#000;display:flex;align-items:center;justify-content:center;height:100vh"><video controls autoplay playsinline style="width:100%;height:100%;object-fit:contain" src="' + String(mediaViewerPost.media_url || '').replace(/"/g, '&quot;') + '"></video></body></html>' }}
              />
            ) : null}
          </View>
        </Modal>
        <Modal visible={walletVisible} transparent animationType="slide" onRequestClose={() => setWalletVisible(false)}>
          <View style={styles.modalBackdrop}>
            <View style={[styles.modalSheet,{maxHeight:'86%'}]}>
              <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{paddingBottom:18}}>
              <View style={styles.modalHeadingRow}>
                <View><Text style={styles.modalEyebrow}>KARMIC COINS</Text><Text style={styles.modalTitle}>Your wallet</Text></View>
                <TouchableOpacity onPress={() => setWalletVisible(false)} style={styles.closeButton}><Text style={styles.closeText}>×</Text></TouchableOpacity>
              </View>
              <View style={styles.walletBalanceCard}>
                <Text style={styles.walletCaption}>AVAILABLE BALANCE</Text>
                <Text style={styles.walletBalanceValue}>◈ {walletBalance.toLocaleString('en-IN')}</Text>
                <Text style={styles.walletMonthlyText}>{monthlyCoinsRemaining.toLocaleString('en-IN')} monthly free coins remaining</Text>
              </View>
              <Text style={styles.postTitle}>Coin packs</Text>
              {[[500,12],[1000,20],[2500,45],[5000,80]].map(([coins,price]) => (
                <TouchableOpacity key={coins} style={styles.walletPackRow} onPress={() => showCoinPurchaseInfo(coins,price)}>
                  <View><Text style={styles.walletPackTitle}>{coins.toLocaleString('en-IN')} Coins</Text><Text style={styles.walletPackSub}>One-time pack · Payment verification required</Text></View>
                  <Text style={styles.walletPackPrice}>₹{price}</Text>
                </TouchableOpacity>
              ))}
              <Text style={styles.walletNotice}>Coins are credited only after a verified payment. Payment gateway is not connected yet.</Text>
              <Text style={styles.postTitle}>Recent activity</Text>
              <ScrollView style={{ maxHeight: 150 }}>
                {walletTransactions.map(item => (
                  <View key={item.id} style={styles.walletLedgerRow}>
                    <Text style={styles.infoText}>{item.description || item.transaction_type.replace(/_/g,' ')}</Text>
                    <Text style={[styles.walletLedgerAmount, item.delta > 0 ? styles.postActionActive : null]}>{item.delta > 0 ? '+' : ''}{item.delta}</Text>
                  </View>
                ))}
                {!walletTransactions.length ? <Text style={styles.emptyStateText}>No wallet activity yet</Text> : null}
              </ScrollView>
              </ScrollView>
            </View>
          </View>
        </Modal>
        <Modal visible={!!coinTargetPost} transparent animationType="slide" onRequestClose={() => setCoinTargetPost(null)}>
          <KeyboardAvoidingView style={styles.modalKeyboard} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <View style={styles.modalBackdrop}>
              <View style={styles.modalSheet}>
                <View style={styles.modalHeadingRow}>
                  <View><Text style={styles.modalEyebrow}>SEND A THANK YOU</Text><Text style={styles.modalTitle}>Karmic Coins</Text></View>
                  <TouchableOpacity onPress={() => setCoinTargetPost(null)} style={styles.closeButton}><Text style={styles.closeText}>×</Text></TouchableOpacity>
                </View>
                <Text style={styles.infoText}>Send coins to {coinTargetPost?.profile?.display_name || 'this post creator'}.</Text>
                <Text style={styles.label}>Coin amount</Text>
                <TextInput value={coinAmount} onChangeText={setCoinAmount} keyboardType="number-pad" maxLength={5} style={styles.input} placeholder="50" placeholderTextColor="#81838B" />
                <Text style={styles.walletMonthlyText}>Wallet balance: ◈ {walletBalance.toLocaleString('en-IN')}</Text>
                <TouchableOpacity style={styles.primaryButton} onPress={sendCoinToPost} disabled={busy}>
                  {busy ? <ActivityIndicator color="#0B0E14" /> : <Text style={styles.primaryText}>Send coins</Text>}
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>
        <Modal visible={!!selectedNewsArticle} transparent animationType="slide" onRequestClose={() => setSelectedNewsArticle(null)}>
          <View style={styles.modalBackdrop}><View style={[styles.modalSheet,{maxHeight:'88%'}]}>
            <View style={styles.modalHeadingRow}><View style={{flex:1,paddingRight:10}}><Text style={styles.modalEyebrow}>KARMIC · LOCAL NEWS</Text><Text style={styles.modalTitle}>Article Reader</Text></View>
              <TouchableOpacity onPress={() => setSelectedNewsArticle(null)} style={styles.closeButton}><Text style={styles.closeText}>×</Text></TouchableOpacity></View>
            <ScrollView showsVerticalScrollIndicator>
              <Text style={{color:'#34D399',fontSize:11,fontWeight:'800',marginBottom:8}}>{selectedNewsArticle?.source_name || 'News source'} · {selectedNewsArticle?.published_at ? new Date(selectedNewsArticle.published_at).toLocaleString('en-IN') : 'Latest'}</Text>
              <Text style={{color:'#F5F7FA',fontSize:21,fontWeight:'900',lineHeight:29,marginBottom:14}}>{selectedNewsArticle?.title || 'Local news'}</Text>
              {selectedNewsArticle?.image_url ? <Image source={{uri:selectedNewsArticle.image_url}} style={[styles.feedImage,{marginBottom:14}]} resizeMode="cover" /> : null}
              <Text style={{color:'#D8E2E8',fontSize:15,lineHeight:24}}>{cleanNewsText(selectedNewsArticle?.content) || cleanNewsText(selectedNewsArticle?.summary) || 'Is khabar ka full text provider se available nahi hai. Neeche original publisher ka link khol kar poori report padh sakte hain.'}</Text>
              <TouchableOpacity style={[styles.primaryButton,{marginTop:22,marginBottom:12}]} onPress={() => {
                const url=selectedNewsArticle?.article_url;
                if(url && (url.startsWith('https://') || url.startsWith('http://'))) Linking.openURL(url).catch(() => Alert.alert('Link open nahi hua','Original article dobara try karein.'));
                else Alert.alert('Link available nahi','Is news ka original link abhi available nahi hai.');
              }}><Text style={styles.primaryText}>Open original article ↗</Text></TouchableOpacity>
            </ScrollView>
          </View></View>
        </Modal>
        <Modal visible={!!updateInfo} transparent animationType="fade" onRequestClose={() => setUpdateInfo(null)}>
          <View style={styles.modalBackdrop}>
            <View style={styles.modalSheet}>
              <Text style={styles.modalEyebrow}>KARMIC · UPDATE</Text>
              <Text style={styles.modalTitle}>Naya update available</Text>
              <Text style={{ color: '#D8E2E8', fontSize: 14, lineHeight: 22, marginTop: 12 }}>
                Karmic ka version {updateInfo?.latestVersion} available hai. Naye features aur fixes ke liye update install karein.
              </Text>
              <TouchableOpacity style={[styles.primaryButton, { marginTop: 20 }]} onPress={() => {
                if (updateInfo?.downloadUrl) Linking.openURL(updateInfo.downloadUrl).catch(() => Alert.alert('Update link nahi khula', 'Thodi der baad dobara try karein.'));
              }}>
                <Text style={styles.primaryText}>Update Karmic</Text>
              </TouchableOpacity>
              {!updateInfo?.mandatory ? <TouchableOpacity onPress={() => setUpdateInfo(null)}><Text style={styles.link}>Abhi nahi</Text></TouchableOpacity> : null}
            </View>
          </View>
        </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:{flex:1,backgroundColor:'#0B0E14',paddingTop:Platform.OS==='android'?(StatusBar.currentHeight||0):0},
  flex:{flex:1},
  container:{flexGrow:1,paddingHorizontal:16,paddingTop:12,paddingBottom:120},
  panel:{backgroundColor:'rgba(255,255,255,0.05)',borderColor:'rgba(255,255,255,0.12)',borderWidth:1,borderRadius:18,padding:18},
  heading:{color:'#F5F7FA',fontSize:27,fontWeight:'800',marginBottom:8},
  subheading:{color:'#A7B1BC',fontSize:14,lineHeight:21,marginBottom:22},
  label:{color:'#D8E2E8',fontSize:12,fontWeight:'700',marginTop:6},
  input:{minHeight:50,borderRadius:14,borderWidth:1,borderColor:'rgba(255,255,255,0.20)',backgroundColor:'rgba(255,255,255,0.09)',color:'#F5F7FA',paddingHorizontal:14,fontSize:15,marginBottom:12},
  primaryButton:{minHeight:50,borderRadius:15,backgroundColor:'#34D399',alignItems:'center',justifyContent:'center',marginTop:7,paddingHorizontal:14},
  primaryText:{color:'#06251A',fontWeight:'900',fontSize:14},
  link:{color:'#34D399',textAlign:'center',padding:12,fontWeight:'700'},
  footnote:{color:'#8995A2',fontSize:11,lineHeight:16,marginTop:14,textAlign:'center'},
  homeShell:{flex:1},
  karmicHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:16,gap:5,minHeight:52,paddingTop:8},
  headerBrand:{flexDirection:'row',alignItems:'center',gap:7,flexShrink:1,minWidth:0},
  logo:{width:32,height:32,borderRadius:11,backgroundColor:'rgba(52,211,153,0.12)',borderWidth:1,borderColor:'rgba(52,211,153,0.35)',alignItems:'center',justifyContent:'center'},
  logoText:{color:'#34D399',fontSize:18,fontWeight:'900'},
  brand:{color:'#F5F7FA',fontSize:21,fontWeight:'800',letterSpacing:0.1},
  locationPill:{borderRadius:999,paddingHorizontal:8,paddingVertical:7,backgroundColor:'rgba(255,255,255,0.07)',borderWidth:1,borderColor:'rgba(255,255,255,0.16)',flexShrink:1},
  locationPillText:{color:'#D8E2E8',fontSize:9,fontWeight:'700'},
  headerIcon:{width:30,height:40,alignItems:'center',justifyContent:'center'},
  headerIconText:{color:'#D8E2E8',fontSize:21},
  searchInput:{backgroundColor:'rgba(255,255,255,0.09)',borderColor:'rgba(255,255,255,0.20)',borderWidth:1,borderRadius:14,color:'#F5F7FA',paddingHorizontal:14,height:46,marginBottom:12},
  requestSearchInput:{backgroundColor:'rgba(255,255,255,0.06)',borderColor:'rgba(255,255,255,0.14)',marginBottom:10},
  requestFilterHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:8},
  requestFilterCaption:{color:'#8995A2',fontSize:9,fontWeight:'800',letterSpacing:1.1},
  requestFilterCount:{color:'#8995A2',fontSize:10,fontWeight:'600'},
  requestFilterScroll:{gap:7,paddingBottom:12},
  requestFilterPill:{minHeight:34,paddingHorizontal:14,borderRadius:999,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(255,255,255,0.06)',borderWidth:1,borderColor:'rgba(255,255,255,0.13)'},
  requestFilterPillActive:{backgroundColor:'rgba(52,211,153,0.14)',borderColor:'rgba(52,211,153,0.45)'},
  requestFilterText:{color:'#A7B1BC',fontSize:11,fontWeight:'700'},
  requestFilterTextActive:{color:'#B9F5DC'},
  requestEmpty:{color:'#8995A2',fontSize:12,textAlign:'center',paddingVertical:24},
  feedTabs:{height:48,flexDirection:'row',backgroundColor:'rgba(255,255,255,0.05)',borderColor:'rgba(255,255,255,0.12)',borderWidth:1,borderRadius:16,padding:4,marginBottom:16},
  feedTab:{flex:1,alignItems:'center',justifyContent:'center',borderRadius:12},
  feedTabActive:{backgroundColor:'rgba(52,211,153,0.13)',borderWidth:1,borderColor:'rgba(52,211,153,0.35)'},
  feedTabText:{color:'#8D98A5',fontWeight:'700',fontSize:14},
  feedTabTextActive:{color:'#DDFCEF'},
  postCard:{backgroundColor:'rgba(255,255,255,0.05)',borderColor:'rgba(255,255,255,0.12)',borderWidth:1,borderRadius:18,padding:14,marginBottom:13},
  authorRow:{flexDirection:'row',alignItems:'center',gap:9,marginBottom:9},
  avatar:{width:40,height:40,borderRadius:20,backgroundColor:'#252A34'},
  avatarFallback:{width:40,height:40,borderRadius:20,backgroundColor:'rgba(52,211,153,0.12)',borderWidth:1,borderColor:'rgba(52,211,153,0.25)',alignItems:'center',justifyContent:'center'},
  avatarInitial:{color:'#B9F5DC',fontSize:17,fontWeight:'800'},
  authorDetails:{flex:1},
  postAuthor:{color:'#F5F7FA',fontSize:14,fontWeight:'800'},
  badgeText:{color:'#34D399',fontSize:10,marginTop:3,fontWeight:'700'},
  postDistance:{color:'#A7B1BC',fontSize:11},
  scorePill:{alignSelf:'flex-start',paddingHorizontal:10,paddingVertical:6,borderRadius:999,backgroundColor:'rgba(255,255,255,0.09)',borderWidth:1,borderColor:'rgba(255,255,255,0.20)',marginBottom:10},
  scoreText:{color:'#CBD5DF',fontSize:10,fontWeight:'600'},
  postTitle:{color:'#F5F7FA',fontSize:16,fontWeight:'800',marginTop:4,marginBottom:6},
  infoText:{color:'#C1CAD4',fontSize:13,lineHeight:19},
  feedImage:{width:'100%',height:210,borderRadius:14,marginTop:10,backgroundColor:'#202630'},
  videoCard:{height:160,borderRadius:14,marginTop:10,backgroundColor:'rgba(255,255,255,0.09)',alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:'rgba(255,255,255,0.20)'},
  videoText:{color:'#34D399',fontWeight:'800',fontSize:15},
  postDate:{color:'#8995A2',fontSize:10,marginTop:9},
  postActionRow:{flexDirection:'row',flexWrap:'wrap',gap:7,marginTop:11},
  postActionButton:{minHeight:36,paddingHorizontal:10,paddingVertical:7,borderRadius:11,backgroundColor:'rgba(255,255,255,0.06)',borderWidth:1,borderColor:'rgba(255,255,255,0.12)',justifyContent:'center'},
  postActionText:{color:'#C1CAD4',fontSize:10,fontWeight:'800'},
  postActionActive:{color:'#34D399'},
  walletPill:{borderRadius:999,paddingHorizontal:8,paddingVertical:7,backgroundColor:'rgba(52,211,153,0.12)',borderWidth:1,borderColor:'rgba(52,211,153,0.32)'},
  walletPillText:{color:'#B9F5DC',fontSize:10,fontWeight:'900'},
  walletBalanceCard:{padding:16,borderRadius:18,backgroundColor:'rgba(52,211,153,0.10)',borderWidth:1,borderColor:'rgba(52,211,153,0.28)',marginBottom:16},
  walletCaption:{color:'#A7B1BC',fontSize:9,fontWeight:'900',letterSpacing:1.2},
  walletBalanceValue:{color:'#F5F7FA',fontSize:30,fontWeight:'900',marginTop:7},
  walletMonthlyText:{color:'#B9F5DC',fontSize:11,fontWeight:'700',marginTop:5},
  walletPackRow:{minHeight:58,flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:13,paddingVertical:10,marginTop:7,borderRadius:13,backgroundColor:'rgba(255,255,255,0.05)',borderWidth:1,borderColor:'rgba(255,255,255,0.12)'},
  walletPackTitle:{color:'#F5F7FA',fontSize:13,fontWeight:'900'},
  walletPackSub:{color:'#8995A2',fontSize:9,marginTop:3},
  walletPackPrice:{color:'#34D399',fontSize:16,fontWeight:'900'},
  walletNotice:{color:'#A7B1BC',fontSize:10,lineHeight:15,marginTop:10,marginBottom:12},
  walletLedgerRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',paddingVertical:8,borderBottomWidth:1,borderBottomColor:'rgba(255,255,255,0.07)'},
  walletLedgerAmount:{color:'#F5F7FA',fontSize:12,fontWeight:'900'},
  mediaViewerRoot:{flex:1,backgroundColor:'#000',justifyContent:'center',alignItems:'center'},
  mediaViewerClose:{position:'absolute',top:Platform.OS==='android'?34:54,right:18,zIndex:5,width:42,height:42,borderRadius:14,backgroundColor:'rgba(20,24,31,0.88)',alignItems:'center',justifyContent:'center'},
  mediaViewerImage:{width:'100%',height:'100%'},
  mediaViewerVideo:{width:'100%',height:'100%',backgroundColor:'#000'},
  acceptGlass:{minHeight:44,paddingHorizontal:16,borderRadius:13,borderWidth:1,borderColor:'rgba(255,255,255,0.20)',backgroundColor:'rgba(52,211,153,0.16)',alignItems:'center',justifyContent:'center',marginTop:10},
  acceptText:{color:'#DDFCEF',fontWeight:'800',fontSize:13},
  acceptDisabled:{backgroundColor:'rgba(255,255,255,0.035)',borderColor:'rgba(255,255,255,0.10)'},
  acceptDisabledText:{color:'#8995A2',fontSize:12,fontWeight:'700'},
  createModeSwitch:{height:46,flexDirection:'row',padding:4,borderRadius:16,backgroundColor:'rgba(255,255,255,0.05)',borderWidth:1,borderColor:'rgba(255,255,255,0.12)',marginBottom:16},
  createModeTab:{flex:1,alignItems:'center',justifyContent:'center',borderRadius:12},
  createModeTabActive:{backgroundColor:'rgba(52,211,153,0.14)',borderWidth:1,borderColor:'rgba(52,211,153,0.35)'},
  createModeText:{color:'#94A3B8',fontSize:13,fontWeight:'700'},
  createModeTextActive:{color:'#B9F5DC'},
  glassButton:{minHeight:46,borderRadius:14,borderWidth:1,borderColor:'rgba(255,255,255,0.20)',backgroundColor:'rgba(255,255,255,0.09)',alignItems:'center',justifyContent:'center',marginTop:7,marginBottom:8},
  secondaryText:{color:'#E7EEF2',fontWeight:'700'},
  mapCard:{backgroundColor:'rgba(255,255,255,0.05)',borderColor:'rgba(255,255,255,0.12)',borderWidth:1,borderRadius:18,padding:10},
  mapFrame:{height:420,borderRadius:14,overflow:'hidden',backgroundColor:'#0B0E14'},
  map:{flex:1,backgroundColor:'#0B0E14'},
  mapPreviewCard:{marginTop:10,padding:13,borderRadius:16,backgroundColor:'rgba(255,255,255,0.06)',borderWidth:1,borderColor:'rgba(52,211,153,0.35)'},
  mapPreviewTop:{flexDirection:'row',alignItems:'center',gap:10},
  mapPreviewName:{color:'#F5F7FA',fontSize:14,fontWeight:'800'},
  mapPreviewMeta:{color:'#34D399',fontSize:10,fontWeight:'700',marginTop:3},
  mapPreviewClose:{width:30,height:30,borderRadius:10,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(255,255,255,0.08)'},
  mapPreviewCloseText:{color:'#D8E2E8',fontSize:21,lineHeight:24},
  mapPreviewTitle:{color:'#F5F7FA',fontSize:15,fontWeight:'800',marginTop:10},
  mapPreviewDescription:{color:'#C1CAD4',fontSize:12,lineHeight:17,marginTop:4},
  mapReputationRow:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:6,marginTop:10},
  mapReputationChip:{color:'#CBD5DF',fontSize:9,fontWeight:'700',paddingHorizontal:8,paddingVertical:5,borderRadius:999,backgroundColor:'rgba(255,255,255,0.08)',borderWidth:1,borderColor:'rgba(255,255,255,0.12)'},
  mapReputationBadge:{color:'#34D399',fontSize:9,fontWeight:'800'},
  mapSafetyActions:{flexDirection:'row',gap:18,marginTop:10},
  mapSafetyText:{color:'#A7B1BC',fontSize:10,fontWeight:'700'},
  mapPreviewAction:{minHeight:42,marginTop:12,borderRadius:12,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(52,211,153,0.16)',borderWidth:1,borderColor:'rgba(52,211,153,0.45)'},
  mapPreviewActionDisabled:{opacity:0.45},
  mapPreviewActionText:{color:'#B9F5DC',fontSize:12,fontWeight:'900'},
  mapHint:{color:'#8995A2',fontSize:11,textAlign:'center',paddingVertical:12},
  floatingPlus:{position:'absolute',right:22,bottom:88,width:58,height:58,borderRadius:29,backgroundColor:'rgba(52,211,153,0.18)',borderWidth:1,borderColor:'rgba(255,255,255,0.20)',alignItems:'center',justifyContent:'center',elevation:6},
  floatingPlusText:{color:'#B9F5DC',fontSize:34,fontWeight:'400',lineHeight:39},
  bottomNav:{flexDirection:'row',justifyContent:'space-around',alignItems:'center',marginHorizontal:14,marginBottom:Platform.OS==='android'?8:12,paddingTop:8,paddingBottom:Platform.OS==='android'?10:14,paddingHorizontal:10,backgroundColor:'rgba(13,17,24,0.94)',borderWidth:1,borderColor:'rgba(255,255,255,0.16)',borderRadius:26,elevation:8},
  navButton:{flex:1,alignItems:'center',justifyContent:'center',minHeight:48,gap:2},
  navIcon:{color:'#8793A0',fontSize:21,fontWeight:'700'},
  navSelected:{color:'#34D399'},
  navLabel:{color:'#8793A0',fontSize:10,fontWeight:'700'},
  navPlus:{width:36,height:32,borderRadius:12,backgroundColor:'rgba(52,211,153,0.16)',borderWidth:1,borderColor:'rgba(255,255,255,0.20)',alignItems:'center',justifyContent:'center'},
  navPlusText:{color:'#B9F5DC',fontSize:25,fontWeight:'500',lineHeight:29},
  modalKeyboard:{flex:1,justifyContent:'flex-end'},
  modalBackdrop:{flex:1,justifyContent:'flex-end',backgroundColor:'rgba(0,0,0,0.68)'},
  modalSheet:{maxHeight:'94%',flexShrink:1,padding:20,paddingBottom:24,backgroundColor:'#151922',borderTopLeftRadius:24,borderTopRightRadius:24,borderWidth:1,borderColor:'rgba(255,255,255,0.12)'},
  modalHeadingRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:18},
  modalEyebrow:{color:'#34D399',fontSize:10,letterSpacing:2,fontWeight:'900',marginBottom:6},
  modalTitle:{color:'#F5F7FA',fontSize:22,fontWeight:'900'},
  closeButton:{width:40,height:40,borderRadius:14,backgroundColor:'rgba(255,255,255,0.09)',borderWidth:1,borderColor:'rgba(255,255,255,0.20)',alignItems:'center',justifyContent:'center'},
  closeText:{color:'#F5F7FA',fontSize:27,lineHeight:30},
  multiline:{minHeight:82,textAlignVertical:'top',paddingTop:12},
  divider:{height:1,backgroundColor:'rgba(255,255,255,0.12)',marginVertical:16},
  profileIdentity:{flexDirection:'row',alignItems:'center',gap:12,marginBottom:12},
  profileDetailsCard:{backgroundColor:'rgba(255,255,255,0.045)',borderColor:'rgba(255,255,255,0.10)',borderWidth:1,borderRadius:16,padding:13,marginBottom:12},
  profileFieldLabel:{color:'#A7B1BC',fontSize:10,fontWeight:'800',letterSpacing:0.7,marginTop:8,marginBottom:6},
  profileFieldInput:{minHeight:44,borderRadius:12,borderWidth:1,borderColor:'rgba(255,255,255,0.14)',backgroundColor:'rgba(255,255,255,0.06)',color:'#F5F7FA',paddingHorizontal:12,paddingVertical:10,fontSize:13,marginBottom:4},
  profileBio:{color:'#D8E2E8',fontSize:12,lineHeight:18,marginBottom:8},
  profileAreaText:{color:'#34D399',fontSize:11,fontWeight:'700',marginBottom:10},
  profileTagSection:{marginTop:8},
  profileTagWrap:{flexDirection:'row',flexWrap:'wrap',gap:7,marginTop:6},
  profileTag:{paddingHorizontal:10,paddingVertical:6,borderRadius:999,backgroundColor:'rgba(52,211,153,0.09)',borderWidth:1,borderColor:'rgba(52,211,153,0.22)'},
  profileTagText:{color:'#B9F5DC',fontSize:10,fontWeight:'700'},
  profileEditButton:{minHeight:38,paddingHorizontal:13,borderRadius:12,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(52,211,153,0.12)',borderWidth:1,borderColor:'rgba(52,211,153,0.30)'},
  profileEditButtonText:{color:'#B9F5DC',fontSize:11,fontWeight:'800'},
  profileAvatar:{width:48,height:48,borderRadius:24,backgroundColor:'rgba(52,211,153,0.14)',borderWidth:1,borderColor:'rgba(52,211,153,0.35)',alignItems:'center',justifyContent:'center'},
  profileAvatarText:{color:'#34D399',fontSize:20,fontWeight:'900'},
  profileName:{color:'#F5F7FA',fontSize:17,fontWeight:'800'},
  profileId:{color:'#8995A2',fontSize:11,marginTop:4,letterSpacing:0.5},
  profileScoreCard:{backgroundColor:'rgba(255,255,255,0.06)',borderColor:'rgba(255,255,255,0.13)',borderWidth:1,borderRadius:17,padding:14,marginBottom:12},
  profileScoreTop:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:13},
  profileSectionLabel:{color:'#8995A2',fontSize:9,fontWeight:'800',letterSpacing:1.1,marginBottom:5},
  profileOutOf:{color:'#8995A2',fontSize:12,fontWeight:'600'},
  profileCategoryRow:{flexDirection:'row',gap:6},
  profileCategoryPill:{flex:1,minHeight:62,borderRadius:12,backgroundColor:'rgba(255,255,255,0.06)',borderWidth:1,borderColor:'rgba(255,255,255,0.10)',padding:8,justifyContent:'space-between'},
  profileCategoryLabel:{color:'#A7B1BC',fontSize:9,fontWeight:'700'},
  profileCategoryScore:{color:'#34D399',fontSize:17,fontWeight:'900',marginTop:5},
  profileRatingsCount:{color:'#8995A2',fontSize:10,marginTop:11},
  profileActivityRow:{flexDirection:'row',gap:9,marginBottom:15},
  profileActivityPill:{flex:1,backgroundColor:'rgba(255,255,255,0.06)',borderWidth:1,borderColor:'rgba(255,255,255,0.12)',borderRadius:14,padding:12},
  profileActivityValue:{color:'#F5F7FA',fontSize:20,fontWeight:'900'},
  profileActivityLabel:{color:'#A7B1BC',fontSize:10,marginTop:4},
  profileHistory:{marginBottom:12},
  profileHistoryTitle:{color:'#F5F7FA',fontSize:13,fontWeight:'800',marginBottom:6},
  profileHistoryItem:{flexDirection:'row',alignItems:'center',gap:9,paddingVertical:10,borderBottomWidth:1,borderBottomColor:'rgba(255,255,255,0.07)'},
  profileHistoryDot:{width:7,height:7,borderRadius:4,backgroundColor:'#34D399'},
  profileHistoryName:{color:'#D8E2E8',fontSize:12,fontWeight:'700'},
  profileHistoryDate:{color:'#8995A2',fontSize:10,marginTop:3},
  profileHistoryStatus:{color:'#34D399',fontSize:10,fontWeight:'700'},
  profileHistoryEmpty:{color:'#8995A2',fontSize:11,paddingVertical:12},
  reputationPanel:{backgroundColor:'rgba(255,255,255,0.05)',borderColor:'rgba(255,255,255,0.12)',borderWidth:1,borderRadius:18,padding:16,marginBottom:14},
  reputationHeadline:{color:'#34D399',fontSize:20,fontWeight:'900'},
  profileBadge:{color:'#34D399',fontSize:11,letterSpacing:1.4,fontWeight:'900',marginTop:7},
  reputationLine:{color:'#C1CAD4',fontSize:12,lineHeight:18,marginTop:7},
  emptyStateText:{color:'#8B96A5',fontSize:12,textAlign:'center',paddingVertical:16},
  chatStatusStrip:{flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:12,paddingVertical:9,marginBottom:12,borderRadius:12,backgroundColor:'rgba(255,255,255,0.06)',borderWidth:1,borderColor:'rgba(255,255,255,0.12)'},
  chatStatusDot:{width:7,height:7,borderRadius:4,backgroundColor:'#34D399'},
  chatStatusText:{flex:1,color:'#C1CAD4',fontSize:11,fontWeight:'700'},
  chatBubble:{alignSelf:'flex-start',maxWidth:'88%',padding:11,marginBottom:8,borderRadius:14,backgroundColor:'rgba(255,255,255,0.06)',borderWidth:1,borderColor:'rgba(255,255,255,0.12)'},
  chatBubbleMine:{alignSelf:'flex-end',backgroundColor:'rgba(52,211,153,0.10)',borderColor:'rgba(52,211,153,0.24)'},
  chatComposer:{flexDirection:'row',alignItems:'center',gap:8,marginTop:8},
  chatInput:{minHeight:46,borderRadius:14,borderWidth:1,borderColor:'rgba(255,255,255,0.14)',backgroundColor:'rgba(255,255,255,0.06)',color:'#F5F7FA',paddingHorizontal:13,fontSize:14},
  notificationRow:{flexDirection:'row',alignItems:'center',paddingVertical:12,paddingHorizontal:10,borderBottomWidth:1,borderBottomColor:'rgba(255,255,255,0.08)',borderRadius:12},
  notificationUnread:{backgroundColor:'rgba(52,211,153,0.06)'},
  unreadDot:{width:8,height:8,borderRadius:4,backgroundColor:'#34D399',marginLeft:12},
});
