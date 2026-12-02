import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, Text, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import BarbellLogo from '../components/BarbellLogo';
import { fonts } from '../theme';

const BLUE = '#0B4EA2';

/** A short branded intro (blue barbell on white) shown before the welcome screen. Tap to skip. */
export default function IntroScreen({ onDone }: { onDone: () => void }) {
  const { width: W } = useWindowDimensions();
  const scale = useRef(new Animated.Value(0.82)).current;
  const fade = useRef(new Animated.Value(0)).current;
  const finished = useRef(false);

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    onDone();
  };

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scale, { toValue: 1, friction: 6, useNativeDriver: true }),
      Animated.timing(fade, { toValue: 1, duration: 500, useNativeDriver: true }),
    ]).start();
    const t = setTimeout(() => {
      Animated.timing(fade, { toValue: 0, duration: 350, useNativeDriver: true }).start(finish);
    }, 2000);
    return () => clearTimeout(t);
  }, []);

  return (
    <Pressable onPress={finish} style={{ flex: 1, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
      <StatusBar style="dark" />
      <Animated.View style={{ alignItems: 'center', gap: 22, opacity: fade, transform: [{ scale }] }}>
        <BarbellLogo width={Math.min(W * 0.72, 320)} color={BLUE} fill="#FFFFFF" strokeWidth={5} />
        <Text style={{ color: BLUE, fontFamily: fonts.display, fontSize: 18, letterSpacing: 6 }}>CORTEX GYM</Text>
      </Animated.View>
    </Pressable>
  );
}
