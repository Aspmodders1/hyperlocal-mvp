import 'react-native-url-polyfill/auto';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Platform, SafeAreaView,
  ScrollView, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, View
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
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

export default function App() {
  const [session, setSession] = useState(null);
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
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
  const [feedLoading, setFeedLoading] = useState(false);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) console.warn(error.message);
      if (mounted && data.session) {
        setSession(data.session);
        setScreen('home');
        ensureProfile(data.session.user);
        loadFeed();
      }
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      if (nextSession) {
        setScreen('home');
        // Defer the profile request until after the auth callback completes.
        setTimeout(() => { ensureProfile(nextSession.user); loadFeed(); }, 0);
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
      id: user.id,
      email: user.email || null,
    }, { onConflict: 'id' });
    if (error) {
      console.warn('Profile setup:', error.message);
      Alert.alert('Profile setup failed', error.message);
    }
  }

  async function sendCode() {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      Alert.alert('Email check karein', 'Sahi email address enter karein.');
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options: { shouldCreateUser: true },
      });
      if (error) throw error;
      setEmail(cleanEmail);
      setOtp('');
      setScreen('verify');
      Alert.alert('Email check karein', 'Aapke inbox me login code bheja gaya hai.');
    } catch (error) {
      Alert.alert('Code nahi bheja gaya', error?.message || 'Internet connection check karke dobara try karein.');
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode() {
    const token = otp.trim();
    if (!/^\d{6}$/.test(token)) {
      Alert.alert('Code check karein', 'Email me mila hua 6-digit code enter karein.');
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.verifyOtp({
        email: email.trim().toLowerCase(),
        token,
        type: 'email',
      });
      if (error) throw error;
      // The auth-state listener switches to Home and creates the profile.
    } catch (error) {
      Alert.alert('Verification failed', error?.message || 'Code dobara check karein.');
    } finally {
      setBusy(false);
    }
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

  async function loadFeed(location = coords) {
    setFeedLoading(true);
    try {
      const { data, error } = await supabase.from('local_posts')
        .select('id,user_id,title,description,category,latitude,longitude,created_at')
        .eq('status', 'active')
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) throw error;
      let visible = data || [];
      if (location) {
        visible = visible
          .map(post => ({ ...post, distance: distanceKm(location, { latitude: post.latitude, longitude: post.longitude }) }))
          .filter(post => post.distance <= 10)
          .sort((a, b) => a.distance - b.distance);
      }
      setPosts(visible);
    } catch (error) {
      Alert.alert('Feed load nahi hua', error?.message || 'Please try again.');
    } finally {
      setFeedLoading(false);
    }
  }

  async function createPost() {
    const title = postTitle.trim();
    if (title.length < 3) {
      Alert.alert('Title likhein', 'Post title kam se kam 3 characters ka hona chahiye.');
      return;
    }
    if (!coords) {
      Alert.alert('Location zaroori hai', 'Post publish karne se pehle Enable my location dabayein.');
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.from('local_posts').insert({
        user_id: session.user.id,
        title,
        description: postDescription.trim() || null,
        category: postCategory,
        latitude: coords.latitude,
        longitude: coords.longitude,
        status: 'active',
      });
      if (error) throw error;
      setPostTitle('');
      setPostDescription('');
      Alert.alert('Post published', 'Aapki post nearby feed me add ho gayi.');
      await loadFeed();
    } catch (error) {
      Alert.alert('Post publish nahi hui', error?.message || 'Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function enableLocation() {
    if (!session?.user?.id) return;
    setBusy(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        setLocationText('Permission not granted');
        Alert.alert('Location permission', 'You can enable location later from your phone settings.');
        return;
      }
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const latitude = position.coords.latitude;
      const longitude = position.coords.longitude;
      const { error } = await supabase.from('users')
        .update({ latitude, longitude, updated_at: new Date().toISOString() })
        .eq('id', session.user.id);
      if (error) throw error;
      setCoords({ latitude, longitude });
      setLocationText('Location enabled and saved to your profile');
      await loadFeed({ latitude, longitude });
    } catch (error) {
      Alert.alert('Could not get location', error.message || 'Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      setOtp('');
      setPassword('');
      setPosts([]);
      setCoords(null);
      setLocationText('Location not enabled');
    } catch (error) {
      Alert.alert('Sign out failed', error?.message || 'Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" backgroundColor="#08111f" />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.brandRow}>
            <View style={styles.logo}><Text style={styles.logoText}>H</Text></View>
            <View>
              <Text style={styles.brand}>Hyperlocal</Text>
              <Text style={styles.tagline}>Your neighbourhood, together.</Text>
            </View>
          </View>

          {screen !== 'home' ? (
            <View style={styles.panel}>
              <Text style={styles.eyebrow}>MILESTONE 1</Text>
              <Text style={styles.heading}>{authMode === 'signup' ? 'Create account' : 'Welcome nearby'}</Text>
              <Text style={styles.subheading}>Email aur password se aasani se sign in karein.</Text>
              <Text style={styles.label}>Email address</Text>
              <TextInput value={email} onChangeText={setEmail} placeholder="you@example.com"
                placeholderTextColor="#718096" keyboardType="email-address" autoCapitalize="none"
                autoCorrect={false} style={styles.input} />
              <Text style={styles.label}>Password (minimum 8 characters)</Text>
              <TextInput value={password} onChangeText={setPassword} placeholder="Enter password"
                placeholderTextColor="#718096" secureTextEntry autoCapitalize="none"
                style={styles.input} />
              <TouchableOpacity style={styles.primaryButton} onPress={submitPasswordAuth} disabled={busy}>
                {busy ? <ActivityIndicator color="#06101d" /> :
                  <Text style={styles.primaryText}>{authMode === 'signup' ? 'Create account' : 'Login with password'}</Text>}
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setAuthMode(authMode === 'signup' ? 'signin' : 'signup')}>
                <Text style={styles.link}>{authMode === 'signup' ? 'Already have an account? Login' : 'New here? Create account'}</Text>
              </TouchableOpacity>
              <Text style={styles.footnote}>Secure email + password authentication by Supabase.</Text>
            </View>

                <>
                  <Text style={styles.label}>6-digit code</Text>
                  <TextInput
                    value={otp}
                    onChangeText={setOtp}
                    placeholder="123456"
                    placeholderTextColor="#718096"
                    keyboardType="number-pad"
                    maxLength={8}
                    style={styles.input}
                    accessibilityLabel="Email verification code"
                  />
                  <TouchableOpacity style={styles.primaryButton} onPress={verifyCode} disabled={busy}>
                    {busy ? <ActivityIndicator color="#06101d" /> : <Text style={styles.primaryText}>Verify and continue</Text>}
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => { setScreen('login'); setOtp(''); }}>
                    <Text style={styles.link}>Change email address</Text>
                  </TouchableOpacity>
                </>
              )}
              <Text style={styles.footnote}>Email OTP sign-in · Secured by Supabase Auth</Text>
            </View>
          ) : (
            <View style={styles.panel}>
              <Text style={styles.eyebrow}>MILESTONE 2 · LOCAL FEED</Text>
              <Text style={styles.heading}>Nearby community</Text>
              <Text style={styles.subheading}>Signed in as {session?.user?.email || 'your account'}.</Text>

              <View style={styles.infoCard}>
                <Text style={styles.infoTitle}>Your location</Text>
                <Text style={styles.infoText}>{locationText}</Text>
                {coords ? <Text style={styles.coordinates}>{coords.latitude.toFixed(4)}, {coords.longitude.toFixed(4)}</Text> : null}
                <TouchableOpacity style={styles.primaryButton} onPress={enableLocation} disabled={busy}>
                  {busy ? <ActivityIndicator color="#06101d" /> : <Text style={styles.primaryText}>Enable / refresh my location</Text>}
                </TouchableOpacity>
              </View>

              <View style={styles.infoCard}>
                <Text style={styles.infoTitle}>Share with your neighbourhood</Text>
                <TextInput value={postTitle} onChangeText={setPostTitle} placeholder="Post title"
                  placeholderTextColor="#718096" style={styles.input} maxLength={90} />
                <TextInput value={postDescription} onChangeText={setPostDescription} placeholder="What would you like to share?"
                  placeholderTextColor="#718096" style={[styles.input, styles.multiline]} multiline />
                <TextInput value={postCategory} onChangeText={setPostCategory} placeholder="Category (e.g. help, alert, general)"
                  placeholderTextColor="#718096" style={styles.input} maxLength={30} />
                <TouchableOpacity style={styles.primaryButton} onPress={createPost} disabled={busy}>
                  {busy ? <ActivityIndicator color="#06101d" /> : <Text style={styles.primaryText}>Publish local post</Text>}
                </TouchableOpacity>
                <Text style={styles.footnote}>Publishing requires location permission. Posts are visible to signed-in users.</Text>
              </View>

              <View style={styles.feedHeader}>
                <Text style={styles.infoTitle}>Nearby posts {coords ? '· within 10 km' : '· latest'}</Text>
                <TouchableOpacity onPress={loadFeed}><Text style={styles.link}>Refresh</Text></TouchableOpacity>
              </View>
              {feedLoading ? <ActivityIndicator color="#69e3c1" style={{ margin: 18 }} /> : null}
              {!feedLoading && posts.length === 0 ? (
                <Text style={styles.infoText}>Abhi koi post nahi hai. Pehli post aap share kar sakte hain.</Text>
              ) : null}
              {posts.map(post => (
                <View key={post.id} style={styles.postCard}>
                  <View style={styles.postMeta}>
                    <Text style={styles.postCategory}>{(post.category || 'general').toUpperCase()}</Text>
                    {typeof post.distance === 'number' ? <Text style={styles.postDistance}>{post.distance.toFixed(1)} km away</Text> : null}
                  </View>
                  <Text style={styles.postTitle}>{post.title}</Text>
                  {post.description ? <Text style={styles.infoText}>{post.description}</Text> : null}
                  <Text style={styles.postDate}>{new Date(post.created_at).toLocaleString()}</Text>
                </View>
              ))}

              <TouchableOpacity style={styles.secondaryButton} onPress={signOut} disabled={busy}>
                <Text style={styles.secondaryText}>Sign out</Text>
              </TouchableOpacity>
            </View>
          )}
          <Text style={styles.footer}>A small favour can make a big difference.</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#08111f' },
  flex: { flex: 1 },
  container: { flexGrow: 1, padding: 22, justifyContent: 'center' },
  brandRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 30, gap: 12 },
  logo: { width: 48, height: 48, borderRadius: 16, backgroundColor: '#69e3c1', alignItems: 'center', justifyContent: 'center' },
  logoText: { color: '#071522', fontSize: 26, fontWeight: '900' },
  brand: { color: '#f5f8ff', fontSize: 23, fontWeight: '800', letterSpacing: 0.2 },
  tagline: { color: '#9aa9bd', fontSize: 12, marginTop: 2 },
  panel: { backgroundColor: '#111e30', borderColor: '#263951', borderWidth: 1, borderRadius: 24, padding: 22 },
  eyebrow: { color: '#69e3c1', fontSize: 11, fontWeight: '800', letterSpacing: 2, marginBottom: 12 },
  heading: { color: '#f5f8ff', fontSize: 29, fontWeight: '800', marginBottom: 8 },
  subheading: { color: '#a9b7c9', fontSize: 14, lineHeight: 21, marginBottom: 24 },
  label: { color: '#dce6f2', fontSize: 13, fontWeight: '700', marginBottom: 8 },
  input: { minHeight: 52, borderRadius: 14, borderWidth: 1, borderColor: '#344961', backgroundColor: '#0a1626', color: '#ffffff', paddingHorizontal: 15, fontSize: 16, marginBottom: 16 },
  primaryButton: { minHeight: 52, borderRadius: 14, backgroundColor: '#69e3c1', alignItems: 'center', justifyContent: 'center', marginTop: 4, paddingHorizontal: 12 },
  primaryText: { color: '#071522', fontWeight: '800', fontSize: 15 },
  link: { color: '#69e3c1', textAlign: 'center', padding: 14, fontWeight: '700' },
  footnote: { color: '#8394aa', fontSize: 11, lineHeight: 16, marginTop: 14, textAlign: 'center' },
  feedHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, marginBottom: 8 },
  multiline: { minHeight: 82, textAlignVertical: 'top', paddingTop: 12 },
  postCard: { backgroundColor: '#0a1626', borderColor: '#263951', borderWidth: 1, borderRadius: 16, padding: 15, marginBottom: 11 },
  postMeta: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  postCategory: { color: '#69e3c1', fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  postDistance: { color: '#9aa9bd', fontSize: 11 },
  postTitle: { color: '#f5f8ff', fontSize: 16, fontWeight: '800', marginBottom: 6 },
  postDate: { color: '#667991', fontSize: 10, marginTop: 9 },
  infoCard: { backgroundColor: '#0a1626', borderColor: '#263951', borderWidth: 1, borderRadius: 17, padding: 16, marginBottom: 14 },
  infoTitle: { color: '#f5f8ff', fontSize: 16, fontWeight: '800', marginBottom: 7 },
  infoText: { color: '#a9b7c9', fontSize: 13, lineHeight: 20 },
  coordinates: { color: '#69e3c1', fontSize: 12, marginTop: 8 },
  secondaryButton: { minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: '#40536a', alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  secondaryText: { color: '#dce6f2', fontWeight: '700' },
  footer: { color: '#667991', textAlign: 'center', fontSize: 11, marginTop: 22 },
});
