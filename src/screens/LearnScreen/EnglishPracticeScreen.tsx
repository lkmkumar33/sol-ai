import React, {useState} from 'react';
import {Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {CosmicOrb} from '../../components/CosmicOrb';
import {ttsStore} from '../../store';

export type EnglishPracticeMode =
  | 'speaking'
  | 'listening'
  | 'grammar'
  | 'conversation';
type Props = {
  mode: EnglishPracticeMode;
  onBack: () => void;
  onChat: () => void;
};

const DATA: Record<
  EnglishPracticeMode,
  {title: string; subtitle: string; prompt: string; hint: string; icon: string}
> = {
  speaking: {
    title: 'Speaking Practice',
    subtitle: 'Build confidence one sentence at a time.',
    prompt: 'Introduce yourself in three sentences.',
    hint: 'Say your name, where you are from, and one thing you enjoy.',
    icon: 'microphone',
  },
  listening: {
    title: 'Listening Practice',
    subtitle: 'Listen carefully, then check what you understood.',
    prompt: 'A short everyday conversation',
    hint: 'Listen to the sentence, then choose the correct meaning.',
    icon: 'headphones',
  },
  grammar: {
    title: 'Grammar Practice',
    subtitle: 'Learn the rule and use it in a sentence.',
    prompt: 'Choose the correct sentence.',
    hint: 'She ___ to work every day.',
    icon: 'book-open-page-variant',
  },
  conversation: {
    title: 'Conversation Practice',
    subtitle: 'Practise useful real-life situations with Sol.',
    prompt: 'At a coffee shop',
    hint: 'You are ordering a drink. Start by greeting the server.',
    icon: 'chat-processing-outline',
  },
};

const lessons = [
  {
    label: 'Beginner',
    detail: 'Simple words and everyday sentences',
    color: '#6FD3FF',
  },
  {
    label: 'Intermediate',
    detail: 'Speak clearly and add detail',
    color: '#B49AFF',
  },
  {
    label: 'Advanced',
    detail: 'Express ideas with confidence',
    color: '#FFC857',
  },
];

export const EnglishPracticeScreen: React.FC<Props> = ({
  mode,
  onBack,
  onChat,
}) => {
  const item = DATA[mode];
  const [selected, setSelected] = useState<number | null>(null);
  const [showHint, setShowHint] = useState(false);
  const playPrompt = () => {
    if (!ttsStore.currentVoice) {
      ttsStore.openSetupSheet();
      return;
    }
    ttsStore.play(`english:${mode}`, `${item.prompt}. ${item.hint}`);
  };
  const answers = ['go', 'goes', 'going'];
  const correct = selected === 1;
  return (
    <View style={s.root}>
      <LinearGradient
        colors={['#151D3A', '#0B0F1F', '#090D1B']}
        style={StyleSheet.absoluteFill}
      />
      <View style={s.glow} />
      <ScrollView
        contentContainerStyle={s.content}
        showsVerticalScrollIndicator={false}>
        <View style={s.top}>
          <Pressable
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="Back"
            style={s.back}>
            <Icon name="arrow-left" color="#FFFFFF" size={22} />
          </Pressable>
          <View style={layout.s1}>
            <Text style={s.kicker}>SOL ENGLISH STUDIO</Text>
            <Text style={s.title}>{item.title}</Text>
          </View>
          <View style={s.level}>
            <Text style={s.levelText}>A1–C2</Text>
          </View>
        </View>
        <LinearGradient
          colors={['#27375D', '#1A2342', '#211C3E']}
          start={{x: 0, y: 0}}
          end={{x: 1, y: 1}}
          style={s.hero}>
          <View style={s.heroLabel}>
            <View style={s.dot} />
            <Text style={s.heroLabelText}>YOUR AI ENGLISH TUTOR</Text>
          </View>
          <CosmicOrb
            state={mode === 'listening' ? 'speaking' : 'idle'}
            size={150}
          />
          <Text style={s.heroTitle}>{item.subtitle}</Text>
          <Text style={s.heroText}>
            Start at your level and move forward at your own pace.
          </Text>
          <Pressable onPress={onChat} style={s.goldButton}>
            <Icon name="message-text-outline" color="#1A1304" size={18} />
            <Text style={s.goldButtonText}>Practise with Sol</Text>
          </Pressable>
        </LinearGradient>
        <Text style={s.section}>Choose your level</Text>
        {lessons.map((level, index) => (
          <Pressable
            key={level.label}
            onPress={() => setSelected(index)}
            style={[
              s.levelCard,
              selected === index && {
                borderColor: level.color,
                backgroundColor: `${level.color}12`,
              },
            ]}>
            <View style={[s.levelIcon, {backgroundColor: `${level.color}20`}]}>
              <Icon
                name={
                  index === 0
                    ? 'sprout'
                    : index === 1
                      ? 'trending-up'
                      : 'star-four-points'
                }
                color={level.color}
                size={21}
              />
            </View>
            <View style={layout.s1}>
              <Text style={s.levelName}>{level.label}</Text>
              <Text style={s.levelDetail}>{level.detail}</Text>
            </View>
            <Icon
              name={selected === index ? 'check-circle' : 'chevron-right'}
              color={selected === index ? level.color : '#98A0B5'}
              size={22}
            />
          </Pressable>
        ))}
        <Text style={s.section}>Today's exercise</Text>
        <View style={s.exercise}>
          <View style={s.exerciseTop}>
            <View style={s.exerciseIcon}>
              <Icon name={item.icon} color="#6FD3FF" size={22} />
            </View>
            <Text style={s.exerciseTag}>PRACTICE</Text>
          </View>
          <Text style={s.exerciseTitle}>{item.prompt}</Text>
          {mode === 'grammar' ? (
            <>
              <Text style={s.exerciseHint}>{item.hint}</Text>
              {answers.map((answer, index) => (
                <Pressable
                  key={answer}
                  onPress={() => setSelected(index)}
                  style={[s.answer, selected === index && answerBorder(index)]}>
                  <Text style={s.answerText}>
                    {
                      [
                        'She go to work every day.',
                        'She goes to work every day.',
                        'She going to work every day.',
                      ][index]
                    }
                  </Text>
                  {selected === index && (
                    <Icon
                      name={index === 1 ? 'check-circle' : 'close-circle'}
                      color={index === 1 ? '#3DDC97' : '#FF6B6B'}
                      size={19}
                    />
                  )}
                </Pressable>
              ))}
              {selected !== null && (
                <Text style={s.feedback}>
                  {correct
                    ? 'Correct! With he, she or it, add -s to the verb.'
                    : 'Try again. Remember the third-person singular rule.'}
                </Text>
              )}
            </>
          ) : (
            <>
              <Text style={s.exerciseHint}>{item.hint}</Text>
              <Pressable
                onPress={() => setShowHint(!showHint)}
                style={s.hintButton}>
                <Icon name="lightbulb-outline" color="#FFC857" size={18} />
                <Text style={s.hintText}>
                  {showHint ? 'Hide tip' : 'Show a tip'}
                </Text>
              </Pressable>
              {showHint && (
                <Text style={s.tip}>
                  Take your time. Use short, clear sentences first. You can make
                  them longer as you improve.
                </Text>
              )}
              <Pressable onPress={playPrompt} style={s.audioButton}>
                <Icon name="volume-high" color="#6FD3FF" size={20} />
                <Text style={s.audioText}>Listen to the prompt</Text>
                <Icon name="play-circle" color="#6FD3FF" size={23} />
              </Pressable>
              <Pressable onPress={onChat} style={s.goldButton}>
                <Icon
                  name={
                    mode === 'speaking'
                      ? 'microphone'
                      : mode === 'conversation'
                        ? 'chat'
                        : 'headphones'
                  }
                  color="#1A1304"
                  size={18}
                />
                <Text style={s.goldButtonText}>
                  {mode === 'speaking'
                    ? 'Open voice practice'
                    : mode === 'conversation'
                      ? 'Start role-play in chat'
                      : 'Answer with Sol'}
                </Text>
              </Pressable>
            </>
          )}
        </View>
        <Text style={s.footer}>
          Your progress stays on this device when supported by the app's
          learning features.
        </Text>
      </ScrollView>
    </View>
  );
};

const s = StyleSheet.create({
  root: {flex: 1, backgroundColor: '#0B0F1F'},
  glow: {
    position: 'absolute',
    top: -110,
    right: -100,
    width: 270,
    height: 270,
    borderRadius: 160,
    backgroundColor: '#344B8A',
    opacity: 0.22,
  },
  content: {padding: 18, paddingBottom: 36, gap: 14},
  top: {flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 4},
  back: {
    width: 42,
    height: 42,
    borderRadius: 15,
    backgroundColor: '#171D33',
    borderWidth: 1,
    borderColor: '#35405F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  kicker: {
    fontSize: 9,
    letterSpacing: 1.5,
    color: '#6FD3FF',
    fontWeight: '800',
  },
  title: {fontSize: 23, color: '#FFFFFF', fontWeight: '800', marginTop: 3},
  level: {
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 7,
    backgroundColor: '#2B2940',
    borderWidth: 1,
    borderColor: '#5B4B37',
  },
  levelText: {fontSize: 10, color: '#FFC857', fontWeight: '800'},
  hero: {
    borderRadius: 26,
    padding: 17,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#465477',
    overflow: 'hidden',
  },
  heroLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    alignSelf: 'flex-start',
  },
  dot: {width: 6, height: 6, borderRadius: 4, backgroundColor: '#3DDC97'},
  heroLabelText: {
    fontSize: 9,
    color: '#AAB7D2',
    letterSpacing: 1.2,
    fontWeight: '800',
  },
  heroTitle: {
    fontSize: 19,
    color: '#FFFFFF',
    fontWeight: '800',
    textAlign: 'center',
    marginTop: 2,
  },
  heroText: {
    fontSize: 12,
    color: '#AAB5CB',
    textAlign: 'center',
    lineHeight: 18,
    marginTop: 5,
    maxWidth: 280,
  },
  goldButton: {
    marginTop: 15,
    minHeight: 46,
    borderRadius: 15,
    backgroundColor: '#FFC857',
    paddingHorizontal: 17,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    alignSelf: 'stretch',
  },
  goldButtonText: {fontSize: 13, color: '#1A1304', fontWeight: '800'},
  section: {fontSize: 17, color: '#FFFFFF', fontWeight: '800', marginTop: 5},
  levelCard: {
    minHeight: 67,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: '#303B5B',
    backgroundColor: '#171D33',
    padding: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  levelIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelName: {fontSize: 14, color: '#FFFFFF', fontWeight: '800'},
  levelDetail: {fontSize: 11, color: '#98A0B5', marginTop: 3},
  exercise: {
    borderRadius: 21,
    padding: 15,
    backgroundColor: '#171D33',
    borderWidth: 1,
    borderColor: '#394463',
    gap: 10,
  },
  exerciseTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  exerciseIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: '#15324A',
    borderWidth: 1,
    borderColor: '#35627A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  exerciseTag: {
    fontSize: 9,
    color: '#FFC857',
    letterSpacing: 1.3,
    fontWeight: '800',
  },
  exerciseTitle: {fontSize: 17, color: '#FFFFFF', fontWeight: '800'},
  exerciseHint: {fontSize: 13, color: '#B2BCD0', lineHeight: 19},
  hintButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    alignSelf: 'flex-start',
    paddingVertical: 7,
  },
  hintText: {fontSize: 12, color: '#FFC857', fontWeight: '700'},
  tip: {
    fontSize: 12,
    color: '#D6DDF0',
    backgroundColor: '#222B49',
    padding: 11,
    borderRadius: 12,
    lineHeight: 18,
  },
  audioButton: {
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#3B5670',
    backgroundColor: '#14243A',
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  audioText: {flex: 1, color: '#FFFFFF', fontSize: 12, fontWeight: '700'},
  answer: {
    minHeight: 45,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: '#3B4563',
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  answerText: {fontSize: 12, color: '#FFFFFF', flex: 1},
  feedback: {fontSize: 12, color: '#3DDC97', lineHeight: 18},
  footer: {
    fontSize: 10,
    color: '#77839E',
    textAlign: 'center',
    lineHeight: 15,
    marginTop: 5,
  },
});

const layout = StyleSheet.create({
  right: {borderColor: '#3DDC97'},
  wrong: {borderColor: '#FF6B6B'},
  s1: {flex: 1},
});

// The second answer is the correct one.
const answerBorder = (index: number) =>
  index === 1 ? layout.right : layout.wrong;
