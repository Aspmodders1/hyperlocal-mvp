import 'react-native-url-polyfill/auto';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, Alert, Image, KeyboardAvoidingView, Linking, Modal, Platform, SafeAreaView,
  ScrollView, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, View
} from 'react-native';
import WebView from 'react-native-webview';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import { createClient, processLock } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://lcaeyihygysnmepghdud.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_o6wDyZ1dCloX6G3VLBULLw_PT5_1iWd';

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    lock: processLock,
  },
});

const MAP_HTML = [
  '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">',
  '<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">',
  '<style>html,body,#map{height:100%;width:100%;margin:0;background:#0B0E14}.leaflet-popup-content-wrapper,.leaflet-popup-tip{background:rgba(255,255,255,0.08);color:#F4F0E8}.leaflet-popup-content{font:14px Arial}.pin-title{font-weight:700;margin-bottom:4px}.pin-meta{color:#D6BD8A;font-size:12px}.leaflet-control-attribution{font-size:9px}</style></head><body><div id="map"></div>',
  '<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script><script>',
  'const data=__MAP_DATA__;const map=L.map("map",{zoomControl:true}).setView([22.5,79],5);',
  'L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"&copy; OpenStreetMap contributors"}).addTo(map);',
  'const bounds=[];data.posts.forEach(function(p){if(typeof p.latitude!=="number"||typeof p.longitude!=="number")return;',
  'const marker=L.marker([p.latitude,p.longitude]).addTo(map);',
  'const title=String(p.title||"Community post").replace(/[&<>]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;"}[c]});',
  'const category=String(p.category||"general").replace(/[&<>"]/g,"");',
  'marker.bindPopup("<div class=\\"pin-title\\">"+title+"</div><div class=\\"pin-meta\\">"+category+" · Tap for details</div>");',
  'marker.on("click",function(){window.ReactNativeWebView.postMessage(JSON.stringify({type:"post",id:p.id}));});bounds.push([p.latitude,p.longitude]);});',
  'if(data.coords){L.circleMarker([data.coords.latitude,data.coords.longitude],{radius:8,color:"#0B0E14",weight:2,fillColor:"#D6BD8A",fillOpacity:1}).addTo(map).bindPopup("Your location");bounds.push([data.coords.latitude,data.coords.longitude]);}',
  'if(bounds.length){map.fitBounds(bounds,{padding:[28,28],maxZoom:14});}setTimeout(function(){map.invalidateSize();},250);',
  '</script></body></html>'
].join('');

export default function App() {
  const [session, setSession] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authMode, setAuthMode] = useState('signin');
  const [screen, setScreen] = useState('login');
  const [busy, setBusy] = useState(false);
  const [locationText, setLocationText] = useState('Location not enabled');
  const [coords, setCoords] = useState(null);
  const [posts, setPosts] = useState([]);
  const [postTitle, setPostTitle] = useState('');
  const [postDescription, setPostDescription] = useState('');
  const [postCategory, setPostCategory] = useState('general');
  const [postMedia, setPostMedia] = useState(null);
  const [feedLoading, setFeedLoading] = useState(false);
  const [viewMode, setViewMode] = useState('feed');
  const [feedTab, setFeedTab] = useState('posts');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [createVisible, setCreateVisible] = useState(false);
  const [profileVisible, setProfileVisible] = useState(false);
  const [requestTitle, setRequestTitle] = useState('');
  const [requestDescription, setRequestDescription] = useState('');
  const [requestCategory, setRequestCategory] = useState('delivery');
  const [requestLat, setRequestLat] = useState('');
  const [requestLon, setRequestLon] = useState('');
  const [favorRequests, setFavorRequests] = useState([]);
  const [broadcastText, setBroadcastText] = useState('');
  const [broadcasts, setBroadcasts] = useState([]);
  const [milestone4Loading, setMilestone4Loading] = useState(false);
  const [chatRequest, setChatRequest] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatDraft, setChatDraft] = useState('');
  const [chatPartnerRating, setChatPartnerRating] = useState(null);
  const [profileReputation, setProfileReputation] = useState(null);
  const [ratingDraft, setRatingDraft] = useState({ bodyLanguage: 5, style: 5, reputation: 5 });
  const [ratedRequestIds, setRatedRequestIds] = useState([]);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) console.warn(error.message);
      if (mounted && data.session) {
        setSession(data.session);
        setScreen('home');
        ensureProfile(data.session.user);
        loadFeed();
        loadMilestone4();
      }
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      if (nextSession) {
        setScreen('home');
        setTimeout(() => { ensureProfile(nextSession.user); loadFeed(); loadMilestone4(); }, 0);
      } else {
        setScreen('login');
      }
    });
    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  async function ensureProfile(user) {
    if (!user?.id) return;
    const { error } = await supabase.from('users').upsert({
      id: user.id, email: user.email || null,
    }, { onConflict: 'id' });
    if (error) console.warn('Profile setup:', error.message);
    const { data: reputationData } = await supabase.rpc('get_user_reputation', { target_user_id: user.id });
    setProfileReputation(reputationData?.[0] || { body_language_score: 0, style_score: 0, reputation_score: 0, overall_reputation_score: 0, rating_count: 0 });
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
    const { data, error } = await supabase.rpc('get_public_reputation', { target_user_ids: ids });
    if (error) throw error;
    return Object.fromEntries((data || []).map(profile => [profile.user_id, profile]));
  }

  function reputationBadge(profile) {
    const score = Number(profile?.overall_reputation_score || 0);
    const count = Number(profile?.rating_count || 0);
    if (!count) return 'NEW MEMBER';
    if (score >= 4.5 && count >= 5) return 'TOP TRUST';
    if (score >= 4) return 'TRUSTED';
    return 'RATED MEMBER';
  }

  async function loadFeed(location = coords) {
    setFeedLoading(true);
    try {
      const { data, error } = await supabase.from('local_posts')
        .select('id,user_id,title,description,category,media_url,media_type,latitude,longitude,created_at')
        .eq('status', 'active')
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) throw error;
      const profiles = await loadPublicReputations((data || []).map(post => post.user_id));
      const visible = (data || []).map(post => ({
        ...post,
        profile: profiles[post.user_id] || null,
        distance: location ? distanceKm(location, { latitude: post.latitude, longitude: post.longitude }) : null,
      }));
      setPosts(visible);
    } catch (error) {
      Alert.alert('Feed load nahi hua', error?.message || 'Please try again.');
    } finally {
      setFeedLoading(false);
    }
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

  async function createPost() {
    const title = postTitle.trim() || postDescription.trim().slice(0, 110);
    if (!title && !postMedia) {
      Alert.alert('Post likhein', 'Text, photo ya video me se kuch add karein.');
      return;
    }
    if (!coords) {
      Alert.alert('Location zaroori hai', 'Post publish karne se pehle Enable my location dabayein.');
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
        latitude: coords.latitude, longitude: coords.longitude, status: 'active',
      });
      if (error) throw error;
      setPostTitle('');
      setPostDescription('');
      setPostMedia(null);
      setCreateVisible(false);
      Alert.alert('Post published', 'Aapki post sabhi signed-in users ki feed me dikh sakti hai.');
      await loadFeed();
    } catch (error) {
      Alert.alert('Post publish nahi hui', error?.message || 'Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function loadMilestone4() {
    setMilestone4Loading(true);
    try {
      const [requestResult, messageResult] = await Promise.all([
        supabase.from('favor_requests')
          .select('id,requester_id,accepted_by,title,description,category,latitude,longitude,status,created_at')
          .in('status', ['open', 'accepted', 'completed'])
          .order('created_at', { ascending: false }).limit(100),
        supabase.from('messages')
          .select('id,sender_id,body,latitude,longitude,created_at')
          .eq('is_broadcast', true)
          .order('created_at', { ascending: false }).limit(100),
      ]);
      if (requestResult.error) throw requestResult.error;
      if (messageResult.error) throw messageResult.error;
      const requestProfiles = await loadPublicReputations((requestResult.data || []).flatMap(item => [item.requester_id, item.accepted_by]));
      setFavorRequests((requestResult.data || []).map(item => ({
        ...item,
        requesterProfile: requestProfiles[item.requester_id] || null,
        helperProfile: requestProfiles[item.accepted_by] || null,
      })));
      setBroadcasts(messageResult.data || []);
      const ratingResult = await supabase.from('favor_ratings')
        .select('favor_request_id').eq('rater_id', session.user.id);
      if (ratingResult.error) throw ratingResult.error;
      setRatedRequestIds((ratingResult.data || []).map(row => row.favor_request_id));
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
      setRequestTitle('');
      setRequestDescription('');
      setCreateVisible(false);
      Alert.alert('Request post ho gayi', 'Ab yeh sabhi signed-in users ko dikh sakti hai; accept sirf 10 km ke andar hoga.');
      await loadMilestone4();
    } catch (error) {
      Alert.alert('Request post nahi hui', error?.message || 'Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function sendLocalBroadcast() {
    const body = broadcastText.trim();
    const latitude = Number(requestLat);
    const longitude = Number(requestLon);
    if (!body) {
      Alert.alert('Message likhein', 'Local broadcast message khali nahi ho sakta.');
      return;
    }
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
        !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      Alert.alert('Location zaroori hai', 'GPS enable karein ya valid latitude/longitude enter karein.');
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.from('messages').insert({
        sender_id: session.user.id,
        receiver_id: null,
        body,
        latitude,
        longitude,
        is_broadcast: true,
      });
      if (error) throw error;
      setBroadcastText('');
      Alert.alert('Local message bhej diya', 'Yeh message sirf 10 km ke andar ke users ko dikhega.');
      await loadMilestone4();
    } catch (error) {
      Alert.alert('Message send nahi hua', error?.message || 'Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function acceptFavorRequest(requestId) {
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
      const { error } = await supabase.rpc('complete_favor_request', { request_id: requestId });
      if (error) throw error;
      Alert.alert('Completed', 'Request ko completed mark kar diya gaya.');
      await loadMilestone4();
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
    setChatRequest(request);
    setChatMessages([]);
    const partnerId = request.requester_id === session.user.id ? request.accepted_by : request.requester_id;
    if (partnerId) {
      const { data, error } = await supabase.rpc('get_user_reputation', { target_user_id: partnerId });
      if (!error) setChatPartnerRating(data?.[0] || null);
    }
    try { await loadChatMessages(request.id); }
    catch (error) { Alert.alert('Chat load nahi hua', error?.message || 'Please retry.'); }
  }

  async function sendChatMessage() {
    const body = chatDraft.trim();
    if (!body || !chatRequest) return;
    const partnerId = chatRequest.requester_id === session.user.id
      ? chatRequest.accepted_by : chatRequest.requester_id;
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
    if (request.requester_id !== session.user.id || !request.accepted_by) return;
    const ratedUserId = request.accepted_by;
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
      const { data: updatedPartnerRating } = await supabase.rpc('get_user_reputation', { target_user_id: ratedUserId });
      setChatPartnerRating(updatedPartnerRating?.[0] || chatPartnerRating);
      await ensureProfile(session.user);
      Alert.alert('Rating saved', 'Teeno ratings helper ki reputation profile me update ho gayi hain.');
    } catch (error) {
      Alert.alert('Rating save nahi hui', error?.message || 'Please try again.');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!chatRequest?.id) return undefined;
    loadChatMessages(chatRequest.id).catch(() => {});
    const channel = supabase.channel('favor-chat-' + chatRequest.id)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'messages',
        filter: 'favor_request_id=eq.' + chatRequest.id,
      }, () => loadChatMessages(chatRequest.id).catch(() => {}))
      .subscribe();
    return () => { supabase.removeChannel(channel); };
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
      setRequestLat(String(latitude));
      setRequestLon(String(longitude));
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
      if (message.type !== 'post') return;
      const post = posts.find(item => String(item.id) === String(message.id));
      if (!post) return;
      Alert.alert(
        post.title || 'Community post',
        (post.description ? post.description + '\n\n' : '') +
        'Category: ' + (post.category || 'general') +
        (typeof post.distance === 'number' ? '\nDistance: ' + post.distance.toFixed(1) + ' km' : '') +
        '\nPosted: ' + new Date(post.created_at).toLocaleString()
      );
    } catch (error) {
      console.warn('Map message error:', error.message);
    }
  }

  const mapHtml = useMemo(() => {
    const data = {
      posts: posts.filter(post => Number.isFinite(Number(post.latitude)) && Number.isFinite(Number(post.longitude)))
        .map(post => ({ id: post.id, title: post.title, category: post.category, latitude: Number(post.latitude), longitude: Number(post.longitude) })),
      coords,
    };
    const safeJson = JSON.stringify(data).replace(/</g, '\\u003c');
    return MAP_HTML.replace('__MAP_DATA__', safeJson);
  }, [posts, coords]);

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
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          {screen !== 'home' ? (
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
                </View>
                <TouchableOpacity style={styles.locationPill} onPress={enableLocation} disabled={busy}>
                  <Text style={styles.locationPillText}>◎ {coords ? 'Within 10 km' : 'Enable location'}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.headerIcon} onPress={() => { setFeedTab('requests'); loadMilestone4(); }}>
                  <Text style={styles.headerIconText}>♧</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.headerIcon} onPress={() => setSearchOpen(v => !v)}>
                  <Text style={styles.headerIconText}>⌕</Text>
                </TouchableOpacity>
              </View>
              {searchOpen ? <TextInput value={searchText} onChangeText={setSearchText} placeholder="Search community..." placeholderTextColor="#858A95" style={styles.searchInput} autoFocus /> : null}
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
                      {feedLoading ? <ActivityIndicator color="#D6BD8A" style={{ margin: 18 }} /> : null}
                      {posts.filter(post => !searchText || (post.title + ' ' + (post.description || '') + ' ' + (post.profile?.display_name || '')).toLowerCase().includes(searchText.toLowerCase())).map(post => (
                        <View key={post.id} style={styles.postCard}>
                          <View style={styles.authorRow}>
                            {post.profile?.avatar_url ? <Image source={{ uri: post.profile.avatar_url }} style={styles.avatar} /> : <View style={styles.avatarFallback}><Text style={styles.avatarInitial}>{(post.profile?.display_name || 'K').slice(0,1).toUpperCase()}</Text></View>}
                            <View style={styles.authorDetails}>
                              <Text style={styles.postAuthor}>{post.profile?.display_name || 'Karmic member'}  ✦</Text>
                              <Text style={styles.badgeText}>{reputationBadge(post.profile)} · {Number(post.profile?.overall_reputation_score || 0).toFixed(1)} ★</Text>
                            </View>
                            <Text style={styles.postDistance}>{typeof post.distance === 'number' ? post.distance.toFixed(1) + ' km' : 'Community'}</Text>
                          </View>
                          <View style={styles.scorePill}>
                            <Text style={styles.scoreText}>Body {Number(post.profile?.body_language_score || 0).toFixed(1)} · Style {Number(post.profile?.style_score || 0).toFixed(1)} · Reputation {Number(post.profile?.reputation_score || 0).toFixed(1)}</Text>
                          </View>
                          {post.title ? <Text style={styles.postTitle}>{post.title}</Text> : null}
                          {post.description ? <Text style={styles.infoText}>{post.description}</Text> : null}
                          {post.media_type === 'image' && post.media_url ? <Image source={{ uri: post.media_url }} style={styles.feedImage} resizeMode="cover" /> : null}
                          {post.media_type === 'video' && post.media_url ? <TouchableOpacity style={styles.videoCard} onPress={() => Linking.openURL(post.media_url)}><Text style={styles.videoText}>▶ Play video</Text></TouchableOpacity> : null}
                          <Text style={styles.postDate}>{new Date(post.created_at).toLocaleString()}</Text>
                        </View>
                      ))}
                    </>
                  ) : (
                    <>
                      {milestone4Loading ? <ActivityIndicator color="#D6BD8A" style={{ margin: 18 }} /> : null}
                      {favorRequests.map(item => {
                        const isMine = item.requester_id === session?.user?.id;
                        const isAcceptedByMe = item.accepted_by === session?.user?.id;
                        const km = coords ? distanceKm(coords, { latitude: Number(item.latitude), longitude: Number(item.longitude) }) : null;
                        const canAccept = item.status === 'open' && !isMine && km !== null && km <= 10;
                        return (
                          <View key={item.id} style={styles.postCard}>
                            <View style={styles.authorRow}>
                              <View style={styles.avatarFallback}><Text style={styles.avatarInitial}>{(item.requesterProfile?.display_name || 'K').slice(0,1).toUpperCase()}</Text></View>
                              <View style={styles.authorDetails}>
                                <Text style={styles.postAuthor}>{item.requesterProfile?.display_name || 'Karmic member'}</Text>
                                <Text style={styles.badgeText}>{reputationBadge(item.requesterProfile)} · {Number(item.requesterProfile?.overall_reputation_score || 0).toFixed(1)} ★</Text>
                              </View>
                              <Text style={styles.postDistance}>{km !== null ? km.toFixed(1) + ' km' : 'Nearby task'}</Text>
                            </View>
                            <View style={styles.scorePill}><Text style={styles.scoreText}>Body {Number(item.requesterProfile?.body_language_score || 0).toFixed(1)} · Style {Number(item.requesterProfile?.style_score || 0).toFixed(1)} · Reputation {Number(item.requesterProfile?.reputation_score || 0).toFixed(1)}</Text></View>
                            <Text style={styles.postTitle}>{item.title}</Text>
                            {item.description ? <Text style={styles.infoText}>{item.description}</Text> : null}
                            <Text style={styles.postDate}>{new Date(item.created_at).toLocaleString()}</Text>
                            {canAccept ? <TouchableOpacity style={styles.acceptGlass} onPress={() => acceptFavorRequest(item.id)} disabled={busy}><Text style={styles.acceptText}>Accept Task · 10 km</Text></TouchableOpacity> : null}
                            {item.status === 'open' && !isMine && !canAccept ? <Text style={styles.postDistance}>10 km ke andar location enable karke accept karein.</Text> : null}
                            {(item.status === 'accepted' || item.status === 'completed') && (isMine || isAcceptedByMe) ? <TouchableOpacity style={styles.glassButton} onPress={() => openChat(item)}><Text style={styles.secondaryText}>Open chat</Text></TouchableOpacity> : null}
                            {item.status === 'accepted' && (isMine || isAcceptedByMe) ? <TouchableOpacity style={styles.glassButton} onPress={() => completeFavorRequest(item.id)} disabled={busy}><Text style={styles.secondaryText}>Task complete</Text></TouchableOpacity> : null}
                            {item.status === 'completed' && isMine && !ratedRequestIds.includes(item.id) ? (
                              <View style={{ marginTop: 10 }}>
                                {[{key:'bodyLanguage',label:'Body Language'},{key:'style',label:'Style'},{key:'reputation',label:'Reputation'}].map(category => (
                                  <View key={category.key} style={{ marginTop: 7 }}>
                                    <Text style={styles.label}>{category.label}</Text>
                                    <View style={{ flexDirection:'row' }}>{[1,2,3,4,5].map(star => <TouchableOpacity key={star} onPress={() => setRatingDraft(current => ({...current,[category.key]:star}))} style={{padding:6}}><Text style={{color:star<=ratingDraft[category.key]?'#D6BD8A':'#858A95',fontSize:24}}>★</Text></TouchableOpacity>)}</View>
                                  </View>
                                ))}
                                <TouchableOpacity style={styles.acceptGlass} onPress={() => submitFavorRating(item)} disabled={busy}><Text style={styles.acceptText}>Submit rating</Text></TouchableOpacity>
                              </View>
                            ) : null}
                            {item.status === 'completed' && isAcceptedByMe ? <Text style={styles.badgeText}>Task completed · rating pending from creator</Text> : null}
                          </View>
                        );
                      })}
                    </>
                  )}
                </>
              ) : (
                <View style={styles.mapCard}>
                  <View style={styles.mapFrame}>
                    <WebView originWhitelist={['*']} source={{ html: mapHtml }} javaScriptEnabled domStorageEnabled onMessage={handleMapMessage} style={styles.map} />
                  </View>
                </View>
              )}
            </View>

              <Text style={styles.subheading}>Signed in as {session?.user?.email || 'your account'}.</Text>
              <View style={styles.reputationPanel}>
                <Text style={styles.reputationHeadline}>Reputation Score · {Number(profileReputation?.overall_reputation_score || 0).toFixed(2)} / 5 ★</Text>
                <Text style={styles.reputationLine}>Body Language {Number(profileReputation?.body_language_score || 0).toFixed(2)} · Style {Number(profileReputation?.style_score || 0).toFixed(2)} · Reputation {Number(profileReputation?.reputation_score || 0).toFixed(2)}</Text>
                <Text style={styles.footnote}>{profileReputation?.rating_count || 0} completed-task ratings · {reputationBadge(profileReputation)}</Text>
              </View>

              {viewMode === 'feed' && (
              <View style={styles.infoCard}>
                
                <Text style={styles.infoTitle}>Mujhe Yeh Chahiye · Local help</Text>
                <Text style={styles.infoText}>Requests sabhi signed-in users ko dikhengi. Accept sirf creator se 10 km ke andar ke users kar sakte hain.</Text>
                <TouchableOpacity onPress={loadMilestone4}>
                  <Text style={styles.link}>Refresh local requests & messages</Text>
                </TouchableOpacity>
                {milestone4Loading ? <ActivityIndicator color="#D6BD8A" style={{ margin: 10 }} /> : null}
                <Text style={styles.infoTitle}>Nearby active requests</Text>
                {favorRequests.length === 0 ? <Text style={styles.infoText}>Abhi koi nearby open ya accepted request nahi hai.</Text> : null}
                {favorRequests.map(item => {
                  const isMine = item.requester_id === session?.user?.id;
                  const isAcceptedByMe = item.accepted_by === session?.user?.id;
                  return (
                    <View key={item.id} style={styles.postCard}>
                      <Text style={styles.postCategory}>{(item.category || 'general').toUpperCase()} · {(item.status || 'open').toUpperCase()}</Text>
                      <Text style={styles.postTitle}>{item.title}</Text>
                      {item.description ? <Text style={styles.infoText}>{item.description}</Text> : null}
                      <Text style={styles.postDate}>{new Date(item.created_at).toLocaleString()}</Text>
                      <Text style={styles.infoText}>Posted by {item.requesterProfile?.display_name || 'Community member'} · Reputation {Number(item.requesterProfile?.overall_reputation_score || 0).toFixed(2)} ★ · {reputationBadge(item.requesterProfile)}</Text>
                      {item.status === 'open' && !isMine && coords && distanceKm(coords, { latitude: Number(item.latitude), longitude: Number(item.longitude) }) <= 10 ? (
                        <TouchableOpacity style={styles.primaryButton} onPress={() => acceptFavorRequest(item.id)} disabled={busy}>
                          <Text style={styles.primaryText}>Accept request · within 10 km</Text>
                        </TouchableOpacity>
                      ) : null}
                      {item.status === 'open' && !isMine && (!coords || distanceKm(coords, { latitude: Number(item.latitude), longitude: Number(item.longitude) }) > 10) ? (
                        <Text style={styles.postDistance}>Accept ke liye 10 km ke andar hona aur location enable karna zaroori hai.</Text>
                      ) : null}
                      {(item.status === 'accepted' || item.status === 'completed') && (isMine || isAcceptedByMe) ? (
                        <TouchableOpacity style={styles.secondaryButton} onPress={() => openChat(item)}>
                          <Text style={styles.secondaryText}>Open 1-on-1 Chat</Text>
                        </TouchableOpacity>
                      ) : null}
                      {item.status === 'completed' && isMine && !ratedRequestIds.includes(item.id) ? (
                        <View style={{ marginTop: 10 }}>
                          <Text style={styles.infoText}>Helper ko rate karein:</Text>
                          {[{ key: 'bodyLanguage', label: 'Body Language' }, { key: 'style', label: 'Style' }, { key: 'reputation', label: 'Reputation' }].map(category => (
                            <View key={category.key} style={{ marginTop: 8 }}>
                              <Text style={styles.label}>{category.label}</Text>
                              <View style={{ flexDirection: 'row', justifyContent: 'center' }}>
                                {[1,2,3,4,5].map(star => (
                                  <TouchableOpacity key={star} onPress={() => setRatingDraft(current => ({ ...current, [category.key]: star }))} style={{ padding: 7 }}>
                                    <Text style={{ color: star <= ratingDraft[category.key] ? '#D6BD8A' : '#81838B', fontSize: 26 }}>★</Text>
                                  </TouchableOpacity>
                                ))}
                              </View>
                            </View>
                          ))}
                          <TouchableOpacity style={styles.primaryButton} onPress={() => submitFavorRating(item)} disabled={busy}>
                            <Text style={styles.primaryText}>Submit 3-category rating</Text>
                          </TouchableOpacity>
                        </View>
                      ) : null}
                      {item.status === 'completed' && isAcceptedByMe ? <Text style={styles.infoText}>Task creator aapke completed task ke baad rating de sakta hai.</Text> : null}
                      {item.status === 'completed' && ratedRequestIds.includes(item.id) ? (
                        <Text style={styles.infoText}>Aap is request ke liye rating de chuke hain.</Text>
                      ) : null}
                      {item.status === 'accepted' && (isMine || isAcceptedByMe) ? (
                        <TouchableOpacity style={styles.secondaryButton} onPress={() => completeFavorRequest(item.id)} disabled={busy}>
                          <Text style={styles.secondaryText}>Mark completed</Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  );
                })}
                {chatRequest ? (
                  <View style={styles.postCard}>
                    <Text style={styles.infoTitle}>1-on-1 Chat · {chatRequest.title}</Text>
                    <Text style={styles.infoText}>Reputation {Number(chatPartnerRating?.overall_reputation_score || 0).toFixed(2)} ★ · Body {Number(chatPartnerRating?.body_language_score || 0).toFixed(2)} · Style {Number(chatPartnerRating?.style_score || 0).toFixed(2)} · Trust {Number(chatPartnerRating?.reputation_score || 0).toFixed(2)}</Text>
                    <View style={{ maxHeight: 260 }}>
                      <ScrollView nestedScrollEnabled>
                        {chatMessages.map(message => (
                          <View key={message.id} style={{ alignSelf: message.sender_id === session.user.id ? 'flex-end' : 'flex-start', backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 12, padding: 10, marginVertical: 4, maxWidth: '88%' }}>
                            <Text style={styles.infoText}>{message.body}</Text>
                            <Text style={styles.postDate}>{new Date(message.created_at).toLocaleTimeString()}</Text>
                          </View>
                        ))}
                      </ScrollView>
                    </View>
                    <TextInput value={chatDraft} onChangeText={setChatDraft}
                      placeholder="Private message likhein..." placeholderTextColor="#81838B"
                      style={styles.input} maxLength={4000} />
                    <TouchableOpacity style={styles.primaryButton} onPress={sendChatMessage} disabled={busy}>
                      <Text style={styles.primaryText}>Send private message</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => setChatRequest(null)}>
                      <Text style={styles.link}>Chat band karein</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}
                <Text style={styles.infoTitle}>Nearby broadcasts</Text>
                {broadcasts.length === 0 ? <Text style={styles.infoText}>Abhi koi local broadcast nahi hai.</Text> : null}
                {broadcasts.map(message => (
                  <View key={message.id} style={styles.postCard}>
                    <Text style={styles.infoText}>{message.body}</Text>
                    <Text style={styles.postDate}>{new Date(message.created_at).toLocaleString()}</Text>
                  </View>
                ))}
              </View>

              )}

              {viewMode === 'map' ? (
                <View style={styles.mapCard}>
                  <Text style={styles.infoTitle}>Nearby posts on map</Text>
                  <Text style={styles.infoText}>Pin par tap karein details dekhne ke liye. Map data OpenStreetMap se aata hai.</Text>
                  <View style={styles.mapFrame}>
                    <WebView
                      originWhitelist={['*']}
                      source={{ html: mapHtml }}
                      javaScriptEnabled
                      domStorageEnabled
                      onMessage={handleMapMessage}
                      style={styles.map}
                    />
                  </View>
                  <Text style={styles.footnote}>© OpenStreetMap contributors · Free map tiles · Internet required</Text>
                </View>
              ) : (
                <>
                  <View style={styles.feedHeader}>
                    <Text style={styles.infoTitle}>Community feed · all posts</Text>
                    <TouchableOpacity onPress={() => loadFeed()}><Text style={styles.link}>Refresh</Text></TouchableOpacity>
                  </View>
                  {feedLoading ? <ActivityIndicator color="#D6BD8A" style={{ margin: 18 }} /> : null}
                  {!feedLoading && posts.length === 0 ? <Text style={styles.infoText}>Abhi koi post nahi hai. Pehli post aap share kar sakte hain.</Text> : null}
                  {posts.map(post => (
                    <View key={post.id} style={styles.postCard}>
                      <View style={styles.postMeta}>
                        <Text style={styles.postCategory}>{(post.category || 'general').toUpperCase()}</Text>
                        {typeof post.distance === 'number' ? <Text style={styles.postDistance}>{post.distance.toFixed(1)} km away</Text> : null}
                      </View>
                      <Text style={styles.postAuthor}>{post.profile?.display_name || 'Community member'} · {reputationBadge(post.profile)}</Text>
                      <Text style={styles.postTitle}>{post.title}</Text>
                      {post.description ? <Text style={styles.infoText}>{post.description}</Text> : null}
                      <Text style={styles.reputationLine}>Reputation {Number(post.profile?.overall_reputation_score || 0).toFixed(2)} ★ · Body {Number(post.profile?.body_language_score || 0).toFixed(1)} · Style {Number(post.profile?.style_score || 0).toFixed(1)} · Trust {Number(post.profile?.reputation_score || 0).toFixed(1)}</Text>
                      {post.media_type === 'image' && post.media_url ? <Image source={{ uri: post.media_url }} style={styles.feedImage} resizeMode="cover" /> : null}
                      {post.media_type === 'video' && post.media_url ? <TouchableOpacity style={styles.videoCard} onPress={() => Linking.openURL(post.media_url)}><Text style={styles.videoText}>▶ Video dekhein</Text></TouchableOpacity> : null}
                      <Text style={styles.postDate}>{new Date(post.created_at).toLocaleString()}</Text>
                    </View>
                  ))}
                </>
              )}

            </View>
          )}

        </ScrollView>
        {screen === 'home' ? (
          <View style={styles.bottomNav}>
            <TouchableOpacity style={styles.navButton} onPress={() => setViewMode('feed')}>
              <Text style={[styles.navIcon, viewMode === 'feed' && styles.navSelected]}>⌂</Text>
              <Text style={[styles.navLabel, viewMode === 'feed' && styles.navSelected]}>Feed</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.navButton} onPress={() => setViewMode('map')}>
              <Text style={[styles.navIcon, viewMode === 'map' && styles.navSelected]}>⌖</Text>
              <Text style={[styles.navLabel, viewMode === 'map' && styles.navSelected]}>Map</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.navButton} onPress={() => setCreateVisible(true)}>
              <View style={styles.navPlus}><Text style={styles.navPlusText}>＋</Text></View>
              <Text style={styles.navLabel}>Create</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.navButton} onPress={() => setProfileVisible(true)}>
              <Text style={styles.navIcon}>◉</Text>
              <Text style={styles.navLabel}>Profile</Text>
            </TouchableOpacity>
          </View>
        ) : null}
        <Modal visible={createVisible} transparent animationType="slide" onRequestClose={() => setCreateVisible(false)}>
          <View style={styles.modalBackdrop}>
            <View style={styles.modalSheet}>
              <View style={styles.modalHeadingRow}>
                <View><Text style={styles.modalEyebrow}>KARMIC COMMUNITY</Text><Text style={styles.modalTitle}>Create a post</Text></View>
                <TouchableOpacity onPress={() => setCreateVisible(false)} style={styles.closeButton}><Text style={styles.closeText}>×</Text></TouchableOpacity>
              </View>
              <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                <TextInput value={postTitle} onChangeText={setPostTitle} placeholder="Add a title (optional)" placeholderTextColor="#77808f" style={styles.input} maxLength={110} />
                <TextInput value={postDescription} onChangeText={setPostDescription} placeholder="What's happening in your neighbourhood?" placeholderTextColor="#77808f" style={[styles.input, styles.multiline]} multiline />
                <TextInput value={postCategory} onChangeText={setPostCategory} placeholder="Category" placeholderTextColor="#77808f" style={styles.input} maxLength={30} />
                <TouchableOpacity style={styles.glassButton} onPress={choosePostMedia} disabled={busy}><Text style={styles.secondaryText}>＋ Add photo or video</Text></TouchableOpacity>
                {postMedia ? <Text style={styles.infoText}>Selected: {postMedia.fileName || postMedia.mediaType}</Text> : null}
                <TouchableOpacity style={styles.primaryButton} onPress={createPost} disabled={busy}>
                  {busy ? <ActivityIndicator color="#0B0E14" /> : <Text style={styles.primaryText}>Publish to Karmic</Text>}
                </TouchableOpacity>
                <TouchableOpacity style={styles.glassButton} onPress={enableLocation} disabled={busy}><Text style={styles.secondaryText}>◎ {coords ? 'Location ready' : 'Enable location to publish'}</Text></TouchableOpacity>
                <View style={styles.divider} />
                <Text style={styles.modalTitle}>Ask for a favour</Text>
                <Text style={styles.infoText}>Your request is visible to the community. Accept is limited to people within 10 km.</Text>
                <TextInput value={requestTitle} onChangeText={setRequestTitle} placeholder="What help do you need?" placeholderTextColor="#77808f" style={styles.input} maxLength={120} />
                <TextInput value={requestDescription} onChangeText={setRequestDescription} placeholder="Add details" placeholderTextColor="#77808f" style={[styles.input, styles.multiline]} multiline />
                <TextInput value={requestCategory} onChangeText={setRequestCategory} placeholder="Category: delivery, help..." placeholderTextColor="#77808f" style={styles.input} maxLength={40} />
                <TouchableOpacity style={styles.glassButton} onPress={enableLocation} disabled={busy}><Text style={styles.secondaryText}>{coords ? 'Location ready' : 'Enable location'}</Text></TouchableOpacity>
                <TouchableOpacity style={styles.primaryButton} onPress={submitFavorRequest} disabled={busy}>
                  {busy ? <ActivityIndicator color="#0B0E14" /> : <Text style={styles.primaryText}>Publish help request</Text>}
                </TouchableOpacity>
              </ScrollView>
            </View>
          </View>
        </Modal>
        <Modal visible={profileVisible} transparent animationType="slide" onRequestClose={() => setProfileVisible(false)}>
          <View style={styles.modalBackdrop}>
            <View style={styles.modalSheet}>
              <View style={styles.modalHeadingRow}>
                <View><Text style={styles.modalEyebrow}>YOUR KARMIC ID</Text><Text style={styles.modalTitle}>Profile & reputation</Text></View>
                <TouchableOpacity onPress={() => setProfileVisible(false)} style={styles.closeButton}><Text style={styles.closeText}>×</Text></TouchableOpacity>
              </View>
              <Text style={styles.infoText}>{session?.user?.email || 'Community member'}</Text>
              <View style={styles.reputationPanel}>
                <Text style={styles.reputationHeadline}>{Number(profileReputation?.overall_reputation_score || 0).toFixed(2)} / 5 ★</Text>
                <Text style={styles.profileBadge}>{reputationBadge(profileReputation)}</Text>
                <Text style={styles.reputationLine}>Body Language  {Number(profileReputation?.body_language_score || 0).toFixed(2)} / 5</Text>
                <Text style={styles.reputationLine}>Style  {Number(profileReputation?.style_score || 0).toFixed(2)} / 5</Text>
                <Text style={styles.reputationLine}>Reputation  {Number(profileReputation?.reputation_score || 0).toFixed(2)} / 5</Text>
                <Text style={styles.footnote}>{profileReputation?.rating_count || 0} completed-task ratings</Text>
              </View>
              <TouchableOpacity style={styles.glassButton} onPress={enableLocation} disabled={busy}><Text style={styles.secondaryText}>◎ {locationText}</Text></TouchableOpacity>
              <TouchableOpacity style={styles.primaryButton} onPress={() => { setProfileVisible(false); signOut(); }} disabled={busy}><Text style={styles.primaryText}>Sign out</Text></TouchableOpacity>
            </View>
          </View>
        </Modal>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:{flex:1,backgroundColor:'#0B0E14',paddingTop:Platform.OS==='android'?(StatusBar.currentHeight||0):0},
  flex:{flex:1},
  container:{flexGrow:1,paddingHorizontal:16,paddingTop:12,paddingBottom:12},
  homeShell:{flex:1},
  karmicHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:18,gap:7},
  headerBrand:{flexDirection:'row',alignItems:'center',gap:8},
  logo:{width:30,height:30,borderRadius:10,backgroundColor:'rgba(255,255,255,0.1)',borderWidth:1,borderColor:'rgba(255,255,255,0.2)',alignItems:'center',justifyContent:'center'},
  logoText:{color:'#D6BD8A',fontSize:18,fontWeight:'900'},
  brand:{color:'#F4F0E8',fontSize:22,fontWeight:'800',letterSpacing:0.3},
  locationPill:{borderRadius:12,paddingHorizontal:10,paddingVertical:8,backgroundColor:'rgba(255,255,255,0.08)',borderWidth:1,borderColor:'rgba(255,255,255,0.18)'},
  locationPillText:{color:'#D8D3C8',fontSize:10,fontWeight:'700'},
  headerIcon:{width:30,height:34,alignItems:'center',justifyContent:'center'},
  headerIconText:{color:'#D8D3C8',fontSize:24},
  searchInput:{backgroundColor:'rgba(255,255,255,0.06)',borderColor:'rgba(255,255,255,0.18)',borderWidth:1,borderRadius:14,color:'#F4F0E8',paddingHorizontal:14,height:46,marginBottom:12},
  feedTabs:{height:48,flexDirection:'row',backgroundColor:'rgba(255,255,255,0.08)',borderColor:'rgba(255,255,255,0.16)',borderWidth:1,borderRadius:14,padding:4,marginBottom:18},
  feedTab:{flex:1,alignItems:'center',justifyContent:'center',borderRadius:10},
  feedTabActive:{backgroundColor:'rgba(255,255,255,0.17)',borderWidth:1,borderColor:'rgba(255,255,255,0.2)'},
  feedTabText:{color:'#9397A0',fontWeight:'700',fontSize:14},
  feedTabTextActive:{color:'#F4F0E8'},
  postCard:{backgroundColor:'rgba(255,255,255,0.075)',borderColor:'rgba(255,255,255,0.17)',borderWidth:1,borderRadius:22,padding:14,marginBottom:14},
  authorRow:{flexDirection:'row',alignItems:'center',gap:9,marginBottom:9},
  avatar:{width:40,height:40,borderRadius:20,backgroundColor:'#252A34'},
  avatarFallback:{width:40,height:40,borderRadius:20,backgroundColor:'rgba(214,189,138,0.2)',borderWidth:1,borderColor:'rgba(214,189,138,0.4)',alignItems:'center',justifyContent:'center'},
  avatarInitial:{color:'#EAD8B0',fontSize:17,fontWeight:'800'},
  authorDetails:{flex:1},
  postAuthor:{color:'#F4F0E8',fontSize:14,fontWeight:'800'},
  badgeText:{color:'#D6BD8A',fontSize:10,marginTop:3,fontWeight:'700'},
  postDistance:{color:'#A7A7AD',fontSize:11},
  scorePill:{alignSelf:'flex-start',paddingHorizontal:10,paddingVertical:6,borderRadius:10,backgroundColor:'rgba(255,255,255,0.09)',borderWidth:1,borderColor:'rgba(255,255,255,0.12)',marginBottom:10},
  scoreText:{color:'#B7BBC3',fontSize:10,fontWeight:'600'},
  postTitle:{color:'#F4F0E8',fontSize:16,fontWeight:'800',marginTop:4,marginBottom:6},
  infoText:{color:'#C0C2C8',fontSize:13,lineHeight:19},
  feedImage:{width:'100%',height:200,borderRadius:15,marginTop:12,backgroundColor:'#202630'},
  videoCard:{height:160,borderRadius:15,marginTop:12,backgroundColor:'rgba(255,255,255,0.08)',alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:'rgba(255,255,255,0.18)'},
  videoText:{color:'#D6BD8A',fontWeight:'800',fontSize:15},
  postDate:{color:'#858A95',fontSize:10,marginTop:10},
  acceptGlass:{minHeight:44,paddingHorizontal:16,borderRadius:13,borderWidth:1,borderColor:'rgba(111,226,231,0.75)',backgroundColor:'rgba(93,205,213,0.16)',alignItems:'center',justifyContent:'center',marginTop:10},
  acceptText:{color:'#DFFBFC',fontWeight:'800',fontSize:13},
  label:{color:'#D8D3C8',fontSize:12,fontWeight:'700',marginTop:6},
  mapCard:{backgroundColor:'rgba(255,255,255,0.05)',borderColor:'rgba(255,255,255,0.16)',borderWidth:1,borderRadius:22,padding:10},
  mapFrame:{height:460,borderRadius:16,overflow:'hidden',backgroundColor:'#0B0E14'},
  map:{flex:1,backgroundColor:'#0B0E14'},
  bottomNav:{flexDirection:'row',justifyContent:'space-around',alignItems:'center',paddingTop:8,paddingBottom:Platform.OS==='android'?10:16,paddingHorizontal:10,backgroundColor:'rgba(255,255,255,0.08)',borderTopWidth:1,borderTopColor:'rgba(255,255,255,0.18)'},
  navButton:{flex:1,alignItems:'center',justifyContent:'center',minHeight:48,gap:2},
  navIcon:{color:'#858790',fontSize:21,fontWeight:'700'},
  navLabel:{color:'#858790',fontSize:10,fontWeight:'700'},
  navSelected:{color:'#D6BD8A'},
  navPlus:{width:36,height:32,borderRadius:12,backgroundColor:'rgba(92,210,220,0.2)',borderWidth:1,borderColor:'rgba(111,226,231,0.7)',alignItems:'center',justifyContent:'center'},
  navPlusText:{color:'#D6BD8A',fontSize:25,fontWeight:'500',lineHeight:29},
  modalBackdrop:{flex:1,justifyContent:'flex-end',backgroundColor:'rgba(0,0,0,0.68)'},
  modalSheet:{maxHeight:'90%',padding:20,paddingBottom:28,backgroundColor:'#151922',borderTopLeftRadius:28,borderTopRightRadius:28,borderWidth:1,borderColor:'rgba(255,255,255,0.18)'},
  modalHeadingRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:18},
  modalEyebrow:{color:'#D6BD8A',fontSize:10,letterSpacing:2,fontWeight:'900',marginBottom:6},
  modalTitle:{color:'#F4F0E8',fontSize:22,fontWeight:'900'},
  closeButton:{width:40,height:40,borderRadius:14,backgroundColor:'rgba(255,255,255,0.08)',borderWidth:1,borderColor:'rgba(255,255,255,0.18)',alignItems:'center',justifyContent:'center'},
  closeText:{color:'#F4F0E8',fontSize:27,lineHeight:30},
  input:{minHeight:50,borderRadius:15,borderWidth:1,borderColor:'rgba(255,255,255,0.18)',backgroundColor:'rgba(255,255,255,0.055)',color:'#F4F0E8',paddingHorizontal:14,fontSize:15,marginBottom:12},
  multiline:{minHeight:82,textAlignVertical:'top',paddingTop:12},
  primaryButton:{minHeight:50,borderRadius:16,backgroundColor:'#D6BD8A',alignItems:'center',justifyContent:'center',marginTop:7,paddingHorizontal:14},
  primaryText:{color:'#0B0E14',fontWeight:'900',fontSize:14},
  secondaryText:{color:'#E7E2D8',fontWeight:'700'},
  glassButton:{minHeight:46,borderRadius:14,borderWidth:1,borderColor:'rgba(255,255,255,0.18)',backgroundColor:'rgba(255,255,255,0.08)',alignItems:'center',justifyContent:'center',marginTop:7,marginBottom:8},
  link:{color:'#D6BD8A',textAlign:'center',padding:12,fontWeight:'700'},
  divider:{height:1,backgroundColor:'rgba(255,255,255,0.14)',marginVertical:16},
  reputationPanel:{backgroundColor:'rgba(255,255,255,0.06)',borderColor:'rgba(214,189,138,0.35)',borderWidth:1,borderRadius:20,padding:16,marginBottom:14},
  reputationHeadline:{color:'#D6BD8A',fontSize:20,fontWeight:'900'},
  reputationLine:{color:'#B6B0A3',fontSize:12,lineHeight:18,marginTop:7},
  profileBadge:{color:'#D6BD8A',fontSize:11,letterSpacing:1.4,fontWeight:'900',marginTop:7},
  footnote:{color:'#898B92',fontSize:11,lineHeight:16,marginTop:14,textAlign:'center'},
  panel:{backgroundColor:'rgba(255,255,255,0.045)',borderColor:'rgba(255,255,255,0.18)',borderWidth:1,borderRadius:26,padding:18},
  heading:{color:'#F4F0E8',fontSize:27,fontWeight:'800',marginBottom:8},
  subheading:{color:'#A7A7AD',fontSize:14,lineHeight:21,marginBottom:22},
  footer:{color:'#777B85',textAlign:'center',fontSize:11,marginTop:22},
});
