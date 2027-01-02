import React, {useEffect} from 'react';
import {StyleSheet, View} from 'react-native';

import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import type {SharedValue} from 'react-native-reanimated';
import Svg, {Circle, Defs, RadialGradient, Stop} from 'react-native-svg';

import type {VoiceVisual} from '../VoiceCloud';

const GLOW = '#7C6CFF';

/** Colour waves inside and around the orb, in the style of a voice assistant. */
const BLOBS = [
  {color: '#22D3EE', turn: 3200, way: 1, stretch: 0.28, shift: 0.13},
  {color: '#A855F7', turn: 4300, way: -1, stretch: 0.22, shift: 0.15},
  {color: '#FF4D9D', turn: 5600, way: 1, stretch: 0.34, shift: 0.11},
  {color: '#4F7CFF', turn: 2600, way: -1, stretch: 0.18, shift: 0.09},
] as const;

interface BlobProps {
  index: number;
  size: number;
  halo: number;
  moving: boolean;
  energy: SharedValue<number>;
}

const Blob: React.FC<BlobProps> = ({index, size, halo, moving, energy}) => {
  const {color, turn, way, stretch, shift} = BLOBS[index]!;
  const spin = useSharedValue(index / BLOBS.length);

  useEffect(() => {
    if (!moving) {
      return;
    }
    spin.value = withRepeat(
      withTiming(spin.value + 1, {duration: turn, easing: Easing.linear}),
      -1,
      false,
    );
    return () => cancelAnimation(spin);
  }, [moving, spin, turn]);

  // The louder the voice, the further each wave stretches out of the circle.
  const style = useAnimatedStyle(() => {
    const e = energy.value;
    const wave = Math.sin(spin.value * Math.PI * 4);
    return {
      opacity: 0.45 + 0.55 * e,
      transform: [
        {rotate: `${way * spin.value * 360}deg`},
        {translateX: size * shift * (0.4 + e)},
        {scaleX: 0.9 + stretch * e + 0.08 * wave},
        {scaleY: 0.9 - 0.08 * wave + 0.1 * e},
      ],
    };
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, style]}>
      <Svg width={halo} height={halo}>
        <Defs>
          <RadialGradient id={`voice-blob-${index}`} cx="50%" cy="50%" r="50%">
            <Stop offset={0} stopColor={color} stopOpacity={0.95} />
            <Stop offset={0.65} stopColor={color} stopOpacity={0.55} />
            <Stop offset={1} stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle
          cx={halo / 2}
          cy={halo / 2}
          r={size * 0.52}
          fill={`url(#voice-blob-${index})`}
        />
      </Svg>
    </Animated.View>
  );
};

interface VoiceOrbProps {
  visual: VoiceVisual;
  /** Mic loudness, 0 to 1. Only used while listening. */
  level: number;
  size: number;
}

/**
 * The orb. Listening: still and unlit until it hears speech, then it glows and
 * swells with the voice. Speaking: glows and sends out ripples. Thinking: a
 * slow, soft pulse. Muted: dark.
 */
export const VoiceOrb: React.FC<VoiceOrbProps> = ({visual, level, size}) => {
  const reduceMotion = useReducedMotion();
  const glow = useSharedValue(0);
  const ripple = useSharedValue(0);
  const halo = size * 1.5;
  const heard = visual === 'listening' ? level : 0;

  useEffect(() => {
    cancelAnimation(glow);
    if (visual === 'listening') {
      glow.value = reduceMotion ? heard : withTiming(heard, {duration: 120});
      return;
    }
    if (visual === 'muted') {
      glow.value = 0;
      return;
    }
    if (reduceMotion) {
      glow.value = 0.6;
      return;
    }
    const speaking = visual === 'speaking';
    glow.value = speaking ? 0.5 : 0.2;
    glow.value = withRepeat(
      withTiming(speaking ? 1 : 0.55, {
        duration: speaking ? 420 : 1200,
        easing: Easing.inOut(Easing.ease),
      }),
      -1,
      true,
    );
    return () => cancelAnimation(glow);
  }, [glow, heard, visual, reduceMotion]);

  const rippling = visual === 'speaking' && !reduceMotion;
  useEffect(() => {
    if (!rippling) {
      return;
    }
    ripple.value = 0;
    ripple.value = withRepeat(
      withTiming(1, {duration: 1600, easing: Easing.linear}),
      -1,
      false,
    );
    return () => cancelAnimation(ripple);
  }, [ripple, rippling]);

  const glowStyle = useAnimatedStyle(() => ({
    opacity: glow.value,
    transform: [{scale: 0.85 + 0.25 * glow.value}],
  }));
  const orbStyle = useAnimatedStyle(() => ({
    transform: [{scale: 1 + 0.1 * glow.value}],
  }));
  const firstRipple = useAnimatedStyle(() => ({
    opacity: 0.6 * (1 - ripple.value),
    transform: [{scale: 1 + 0.5 * ripple.value}],
  }));
  const secondRipple = useAnimatedStyle(() => {
    const p = (ripple.value + 0.5) % 1;
    return {opacity: 0.6 * (1 - p), transform: [{scale: 1 + 0.5 * p}]};
  });

  const shown = visual === 'listening' && level === 0 ? 'still' : visual;
  const moving = !reduceMotion && shown !== 'still' && shown !== 'muted';
  const circle = {width: size, height: size, borderRadius: size / 2};

  return (
    <View style={[styles.center, {width: halo, height: halo}]}>
      <Animated.View
        testID={heard > 0 ? 'voice-glow-hearing' : 'voice-glow'}
        style={[StyleSheet.absoluteFill, glowStyle]}>
        <Svg width={halo} height={halo}>
          <Defs>
            <RadialGradient id="voice-halo" cx="50%" cy="50%" r="50%">
              <Stop offset={0.55} stopColor={GLOW} stopOpacity={0.8} />
              <Stop offset={1} stopColor={GLOW} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle
            cx={halo / 2}
            cy={halo / 2}
            r={halo / 2}
            fill="url(#voice-halo)"
          />
        </Svg>
      </Animated.View>
      {visual !== 'muted' &&
        BLOBS.map((blob, index) => (
          <Blob
            key={blob.color}
            index={index}
            size={size}
            halo={halo}
            moving={moving}
            energy={glow}
          />
        ))}
      {rippling && (
        <>
          <Animated.View style={[styles.ripple, circle, firstRipple]} />
          <Animated.View style={[styles.ripple, circle, secondRipple]} />
        </>
      )}
      <Animated.View style={[styles.orb, circle, orbStyle]}>
        <View
          testID={`voice-cloud-${shown}`}
          style={[circle, styles.core, visual === 'muted' && styles.muted]}>
          <View style={styles.shine} />
        </View>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  center: {alignItems: 'center', justifyContent: 'center'},
  ripple: {position: 'absolute', borderWidth: 2, borderColor: GLOW},
  orb: {alignItems: 'center', justifyContent: 'center'},
  // A glassy core: the colour waves show through it.
  core: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.45)',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  shine: {
    position: 'absolute',
    top: '14%',
    left: '20%',
    width: '26%',
    height: '16%',
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.35)',
    transform: [{rotate: '-30deg'}],
  },
  muted: {opacity: 0.3, backgroundColor: '#39445F'},
});
