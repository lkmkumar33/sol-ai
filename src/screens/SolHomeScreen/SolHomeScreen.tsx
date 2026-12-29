import React from 'react';
import {Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import {DrawerActions, useNavigation} from '@react-navigation/native';
import type {NavigationProp, ParamListBase} from '@react-navigation/native';
import LinearGradient from 'react-native-linear-gradient';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {CosmicOrb} from '../../components/CosmicOrb';
import {ROUTES} from '../../utils/navigationConstants';

const quickActions = [
  {
    icon: 'robot-happy-outline',
    title: 'AI Agents',
    detail: 'Meet your assistants',
    route: ROUTES.SOL_STUDIO,
    tint: '#8E83FF',
  },
  {
    icon: 'cube-outline',
    title: 'AI Models',
    detail: 'On-device intelligence',
    route: ROUTES.MODELS,
    tint: '#6FD3FF',
  },
  {
    icon: 'cloud-outline',
    title: 'Providers',
    detail: 'Connect cloud AI',
    route: ROUTES.SOL_PROVIDERS,
    tint: '#FFC857',
  },
  {
    icon: 'brain',
    title: 'Knowledge',
    detail: 'Your private library',
    route: ROUTES.SOL_KNOWLEDGE,
    tint: '#56D6B2',
  },
  {
    icon: 'speedometer',
    title: 'Benchmark',
    detail: 'Measure performance',
    route: ROUTES.BENCHMARK,
    tint: '#FF9B72',
  },
  {
    icon: 'cog-outline',
    title: 'Settings',
    detail: 'Make Sol yours',
    route: ROUTES.SETTINGS,
    tint: '#A9B5D1',
  },
];
const tabs = [
  ['home', 'Home', ROUTES.HOME],
  ['message-text-outline', 'Chat', ROUTES.CHAT],
  ['robot-outline', 'Agents', ROUTES.SOL_STUDIO],
  ['book-open-page-variant-outline', 'Learn', ROUTES.LEARN],
  ['dots-grid', 'More', ''],
];
const greeting = () => {
  const hour = new Date().getHours();
  return hour < 12
    ? 'Good morning'
    : hour < 17
      ? 'Good afternoon'
      : 'Good evening';
};

export const SolHomeScreen: React.FC = () => {
  const navigation = useNavigation<NavigationProp<ParamListBase>>();
  const insets = useSafeAreaInsets();
  const open = (route: string) => navigation.navigate(route);

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={['#111A35', '#0B0F1F', '#080C19']}
        style={StyleSheet.absoluteFill}
      />
      <View pointerEvents="none" style={styles.ambientTop} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, {paddingTop: insets.top + 12}]}>
        <View style={styles.header}>
          <View style={styles.brandMark}>
            <Text style={styles.brandMarkText}>S</Text>
          </View>
          <View style={styles.brandCopy}>
            <Text style={styles.brand}>Sol AI</Text>
            <Text style={styles.brandSub}>YOUR INTELLIGENCE, IN ORBIT</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open menu"
            onPress={() => navigation.dispatch(DrawerActions.openDrawer())}
            style={styles.menuButton}>
            <Icon name="menu" size={23} color="#FFFFFF" />
          </Pressable>
        </View>

        <View style={styles.welcomeRow}>
          <View style={styles.welcomeCopy}>
            <Text style={styles.eyebrow}>YOUR PERSONAL AI COMPANION</Text>
            <Text style={styles.greeting}>{greeting()}.</Text>
            <Text style={styles.subtitle}>
              What would you like to explore today?
            </Text>
          </View>
          <View style={styles.statusPill}>
            <View style={styles.statusDot} />
            <Text style={styles.statusText}>READY</Text>
          </View>
        </View>

        <LinearGradient
          colors={[
            'rgba(37,47,83,0.96)',
            'rgba(19,26,52,0.96)',
            'rgba(24,22,48,0.96)',
          ]}
          start={{x: 0, y: 0}}
          end={{x: 1, y: 1}}
          style={styles.hero}>
          <View style={styles.heroTopline}>
            <View style={styles.liveTag}>
              <View style={styles.liveDot} />
              <Text style={styles.liveText}>SOL CORE ACTIVE</Text>
            </View>
            <Icon name="creation" color="#FFC857" size={19} />
          </View>
          <CosmicOrb state="idle" size={174} />
          <Text style={styles.heroTitle}>A universe of ideas.</Text>
          <Text style={styles.heroBody}>
            Ask anything, create something, or learn a new skill with Sol.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => open(ROUTES.CHAT)}
            style={styles.primaryButton}>
            <LinearGradient
              colors={['#FFE39A', '#FFC857', '#F3A72E']}
              start={{x: 0, y: 0}}
              end={{x: 1, y: 0}}
              style={styles.primaryGradient}>
              <Icon
                name="message-processing-outline"
                size={19}
                color="#1A1304"
              />
              <Text style={styles.primaryText}>Start a conversation</Text>
              <Icon name="arrow-up-right" size={19} color="#1A1304" />
            </LinearGradient>
          </Pressable>
          <View style={styles.heroFoot}>
            <Icon name="shield-check-outline" color="#98A0B5" size={14} />
            <Text style={styles.heroFootText}>
              Run locally when an on-device model is active
            </Text>
          </View>
        </LinearGradient>

        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Learn with Sol</Text>
            <Text style={styles.sectionHint}>
              Build confidence, one step at a time
            </Text>
          </View>
          <Pressable onPress={() => open(ROUTES.LEARN)}>
            <Text style={styles.seeAll}>
              Explore <Icon name="arrow-right" size={13} color="#FFC857" />
            </Text>
          </Pressable>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => open(ROUTES.LEARN)}
          style={styles.learnCard}>
          <LinearGradient
            colors={['rgba(35,58,92,0.96)', 'rgba(24,30,60,0.96)']}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.learnIcon}>
            <Icon name="school-outline" size={27} color="#6FD3FF" />
          </View>
          <View style={styles.learnCopy}>
            <Text style={styles.learnTitle}>English Learning</Text>
            <Text style={styles.learnBody}>
              Words, grammar, listening and speaking practice.
            </Text>
            <Text style={styles.learnCta}>Continue learning →</Text>
          </View>
          <Icon name="chevron-right" color="#FFC857" size={25} />
        </Pressable>

        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Your AI workspace</Text>
            <Text style={styles.sectionHint}>
              Everything you need, in one place
            </Text>
          </View>
        </View>
        <View style={styles.grid}>
          {quickActions.map(item => (
            <Pressable
              key={item.title}
              accessibilityRole="button"
              onPress={() => open(item.route)}
              style={styles.actionCard}>
              <View
                style={[
                  styles.actionIcon,
                  {
                    backgroundColor: `${item.tint}18`,
                    borderColor: `${item.tint}55`,
                  },
                ]}>
                <Icon name={item.icon} size={23} color={item.tint} />
              </View>
              <Text style={styles.actionTitle}>{item.title}</Text>
              <Text style={styles.actionDetail}>{item.detail}</Text>
              <View style={styles.actionArrow}>
                <Icon name="arrow-up-right" size={15} color="#FFC857" />
              </View>
            </Pressable>
          ))}
        </View>
        <View style={styles.footerSpace} />
      </ScrollView>

      <View style={[styles.tabs, {paddingBottom: Math.max(insets.bottom, 8)}]}>
        {tabs.map(([icon, label, route]) => {
          const active = label === 'Home';
          return (
            <Pressable
              key={label}
              accessibilityRole="button"
              accessibilityState={{selected: active}}
              style={styles.tab}
              onPress={() =>
                route
                  ? open(route)
                  : navigation.dispatch(DrawerActions.openDrawer())
              }>
              <View style={[styles.tabIcon, active && styles.tabIconActive]}>
                <Icon
                  name={icon}
                  size={21}
                  color={active ? '#FFC857' : '#98A0B5'}
                />
              </View>
              <Text style={[styles.tabText, active && styles.tabTextActive]}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: '#0B0F1F'},
  ambientTop: {
    position: 'absolute',
    top: -130,
    right: -100,
    width: 300,
    height: 300,
    borderRadius: 300,
    backgroundColor: '#243B72',
    opacity: 0.2,
  },
  content: {paddingHorizontal: 18, paddingBottom: 24, gap: 22},
  header: {flexDirection: 'row', alignItems: 'center', gap: 11},
  brandMark: {
    width: 43,
    height: 43,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: '#FFC857',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#28213A',
  },
  brandMarkText: {fontSize: 25, fontWeight: '800', color: '#FFC857'},
  brandCopy: {flex: 1, gap: 1},
  brand: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },
  brandSub: {
    fontSize: 8,
    color: '#98A0B5',
    letterSpacing: 1.5,
    fontWeight: '700',
  },
  menuButton: {
    width: 42,
    height: 42,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#34405E',
    backgroundColor: '#171D33',
    alignItems: 'center',
    justifyContent: 'center',
  },
  welcomeRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  welcomeCopy: {flex: 1, gap: 5},
  eyebrow: {
    fontSize: 9,
    letterSpacing: 1.35,
    color: '#6FD3FF',
    fontWeight: '700',
  },
  greeting: {fontSize: 27, lineHeight: 33, fontWeight: '800', color: '#FFFFFF'},
  subtitle: {fontSize: 13, color: '#98A0B5'},
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#285A58',
    paddingHorizontal: 9,
    paddingVertical: 6,
    backgroundColor: '#12302F',
  },
  statusDot: {width: 6, height: 6, borderRadius: 3, backgroundColor: '#3DDC97'},
  statusText: {
    fontSize: 9,
    color: '#3DDC97',
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  hero: {
    borderRadius: 27,
    borderWidth: 1,
    borderColor: '#4A5274',
    padding: 17,
    alignItems: 'center',
    overflow: 'hidden',
    shadowColor: '#6FD3FF',
    shadowOpacity: 0.13,
    shadowRadius: 22,
    elevation: 7,
  },
  heroTopline: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  liveTag: {flexDirection: 'row', alignItems: 'center', gap: 6},
  liveDot: {width: 6, height: 6, borderRadius: 3, backgroundColor: '#3DDC97'},
  liveText: {
    fontSize: 9,
    color: '#A9B7D5',
    letterSpacing: 1.1,
    fontWeight: '700',
  },
  heroTitle: {fontSize: 22, color: '#FFFFFF', fontWeight: '800', marginTop: -3},
  heroBody: {
    fontSize: 13,
    lineHeight: 19,
    color: '#B5BDD0',
    textAlign: 'center',
    maxWidth: 270,
    marginTop: 4,
  },
  primaryButton: {alignSelf: 'stretch', marginTop: 17},
  primaryGradient: {
    borderRadius: 16,
    minHeight: 49,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  primaryText: {fontSize: 14, fontWeight: '800', color: '#1A1304'},
  heroFoot: {flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 12},
  heroFootText: {fontSize: 10, color: '#98A0B5'},
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: -10,
  },
  sectionTitle: {fontSize: 18, color: '#FFFFFF', fontWeight: '800'},
  sectionHint: {fontSize: 11, color: '#98A0B5', marginTop: 3},
  seeAll: {fontSize: 12, color: '#FFC857', fontWeight: '700'},
  learnCard: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#3B5272',
    padding: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    overflow: 'hidden',
  },
  learnIcon: {
    width: 49,
    height: 49,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#4C9FC0',
    backgroundColor: '#15314A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  learnCopy: {flex: 1, gap: 4},
  learnTitle: {fontSize: 15, color: '#FFFFFF', fontWeight: '800'},
  learnBody: {fontSize: 11, lineHeight: 16, color: '#AAB5CB'},
  learnCta: {fontSize: 11, color: '#FFC857', fontWeight: '700', marginTop: 3},
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 11,
  },
  actionCard: {
    width: '48.3%',
    minHeight: 119,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#303B5B',
    backgroundColor: '#171D33',
    gap: 5,
  },
  actionIcon: {
    width: 37,
    height: 37,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 3,
  },
  actionTitle: {fontSize: 13, color: '#FFFFFF', fontWeight: '800'},
  actionDetail: {fontSize: 10, color: '#98A0B5'},
  actionArrow: {position: 'absolute', right: 11, top: 13},
  footerSpace: {height: 4},
  tabs: {
    flexDirection: 'row',
    backgroundColor: '#10172B',
    borderTopWidth: 1,
    borderTopColor: '#303A59',
    paddingTop: 8,
  },
  tab: {flex: 1, alignItems: 'center', gap: 2},
  tabIcon: {
    width: 37,
    height: 29,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  tabIconActive: {backgroundColor: '#332A1C'},
  tabText: {fontSize: 10, color: '#98A0B5'},
  tabTextActive: {color: '#FFC857', fontWeight: '700'},
});
