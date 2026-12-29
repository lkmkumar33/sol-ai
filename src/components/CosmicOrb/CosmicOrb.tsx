import React, {useEffect, useRef} from 'react';
import {Animated, Easing, StyleSheet, View} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';

export type OrbState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'muted';

const palette: Record<OrbState, {outer: string; inner: string; core: string}> =
  {
    idle: {outer: '#6FD3FF', inner: '#6A63FF', core: '#B8F0FF'},
    listening: {outer: '#FFC857', inner: '#FF8B3D', core: '#FFF3C4'},
    thinking: {outer: '#8B7CFF', inner: '#45B8FF', core: '#D8D4FF'},
    speaking: {outer: '#FFC857', inner: '#6FD3FF', core: '#FFFFFF'},
    muted: {outer: '#65708E', inner: '#39445F', core: '#A7B0C4'},
  };

export const CosmicOrb: React.FC<{state?: OrbState; size?: number}> = ({
  state = 'idle',
  size = 176,
}) => {
  const pulse = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;
  const colors = palette[state];

  useEffect(() => {
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: state === 'listening' || state === 'speaking' ? 520 : 1450,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: state === 'listening' || state === 'speaking' ? 520 : 1450,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    const spinLoop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 14000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    pulseLoop.start();
    spinLoop.start();
    return () => {
      pulseLoop.stop();
      spinLoop.stop();
      pulse.setValue(0);
      spin.setValue(0);
    };
  }, [pulse, spin, state]);

  const scale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [
      0.94,
      state === 'listening' || state === 'speaking' ? 1.08 : 1.02,
    ],
  });
  const glowOpacity = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.28, state === 'muted' ? 0.12 : 0.72],
  });
  const rotate = spin.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });
  const ring = size * 0.9;

  return (
    <View style={[styles.stage, {width: size, height: size}]}>
      <Animated.View
        style={[
          styles.glow,
          {
            width: size * 0.78,
            height: size * 0.78,
            borderRadius: size,
            backgroundColor: colors.outer,
            opacity: glowOpacity,
            transform: [{scale}],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.orbit,
          {
            width: ring,
            height: ring * 0.42,
            borderColor: colors.outer,
            transform: [{rotate: '-24deg'}, {scale}],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.orbit,
          styles.orbitSecond,
          {
            width: ring * 0.82,
            height: ring * 0.38,
            borderColor: colors.inner,
            transform: [{rotate: rotate}],
          },
        ]}
      />
      <View
        style={[
          styles.coreWrap,
          {
            width: size * 0.58,
            height: size * 0.58,
            borderRadius: size,
            borderColor: colors.outer,
          },
        ]}>
        <LinearGradient
          colors={[colors.core, colors.outer, colors.inner, '#171D33']}
          locations={[0, 0.2, 0.62, 1]}
          style={styles.core}
        />
        <View style={styles.coreHighlight} />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  stage: {alignItems: 'center', justifyContent: 'center'},
  glow: {position: 'absolute'},
  orbit: {
    position: 'absolute',
    borderWidth: 1.5,
    borderRadius: 999,
    opacity: 0.8,
  },
  orbitSecond: {borderWidth: 1, borderStyle: 'dashed', opacity: 0.55},
  coreWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    backgroundColor: '#121A32',
    overflow: 'hidden',
    shadowColor: '#FFC857',
    shadowOpacity: 0.6,
    shadowRadius: 24,
    elevation: 12,
  },
  core: {width: '100%', height: '100%', borderRadius: 999},
  coreHighlight: {
    position: 'absolute',
    top: '15%',
    left: '20%',
    width: '25%',
    height: '18%',
    borderRadius: 99,
    backgroundColor: '#FFFFFF',
    opacity: 0.55,
    transform: [{rotate: '-35deg'}],
  },
});
