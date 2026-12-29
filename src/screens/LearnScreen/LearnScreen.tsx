import React, {useEffect, useState} from 'react';
import {BackHandler, Pressable, ScrollView, Text, View} from 'react-native';
import {observer} from 'mobx-react';
import {DrawerActions, useNavigation} from '@react-navigation/native';
import LinearGradient from 'react-native-linear-gradient';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';

import {ttsStore} from '../../store';
import {learnStore} from '../../store/LearnStore';
import {ROUTES} from '../../utils/navigationConstants';
import {dailyWords, pickQuestions, Question} from './content';
import {styles, NEON} from './styles';
import {
  EnglishPracticeMode,
  EnglishPracticeScreen,
} from './EnglishPracticeScreen';

type Page =
  | 'home'
  | 'words'
  | 'quiz'
  | 'result'
  | 'progress'
  | EnglishPracticeMode;

const speak = (text: string) => {
  if (!ttsStore.currentVoice) {
    ttsStore.openSetupSheet();
    return;
  }
  ttsStore.play(`learn:${text}`, text);
};

const NeonButton: React.FC<{
  label: string;
  onPress: () => void;
  testID?: string;
}> = ({label, onPress, testID}) => (
  <Pressable accessibilityRole="button" onPress={onPress} testID={testID}>
    <LinearGradient
      colors={[NEON.violet, NEON.blue]}
      start={{x: 0, y: 0}}
      end={{x: 1, y: 0}}
      style={styles.button}>
      <Text style={styles.buttonText}>{label}</Text>
    </LinearGradient>
  </Pressable>
);

const Tile: React.FC<{
  icon: string;
  title: string;
  detail: string;
  onPress?: () => void;
  testID?: string;
}> = ({icon, title, detail, onPress, testID}) => (
  <Pressable
    accessibilityRole={onPress ? 'button' : undefined}
    onPress={onPress}
    testID={testID}
    style={styles.tile}>
    <Icon name={icon} size={28} color={NEON.cyan} />
    <Text style={styles.tileTitle}>{title}</Text>
    <Text style={styles.muted}>{detail}</Text>
  </Pressable>
);

const Words = observer(() => (
  <>
    {dailyWords().map(word => {
      const done = learnStore.learnedWords.includes(word.word);
      return (
        <View key={word.word} style={styles.card}>
          <View style={styles.row}>
            <Text style={[styles.cardTitle, styles.flex]}>{word.word}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Hear ${word.word}`}
              hitSlop={10}
              onPress={() => speak(`${word.word}. ${word.example}`)}>
              <Icon name="volume-high" size={26} color={NEON.cyan} />
            </Pressable>
          </View>
          <Text style={styles.body}>
            [{word.type}] {word.meaning}
          </Text>
          <Text style={styles.body}>{word.hindi}</Text>
          <Text style={styles.muted}>{word.example}</Text>
          <Pressable
            accessibilityRole="button"
            disabled={done}
            testID={`learn-word-${word.word}`}
            onPress={() => learnStore.markLearned(word.word)}
            style={[styles.chip, done && styles.chipDone]}>
            <Text style={styles.chipText}>
              {done ? 'Learned ✓' : 'I learned this'}
            </Text>
          </Pressable>
        </View>
      );
    })}
  </>
));

const Quiz: React.FC<{onDone: (right: number, total: number) => void}> = ({
  onDone,
}) => {
  const [questions] = useState<Question[]>(() => pickQuestions());
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number>();
  const [right, setRight] = useState(0);
  const question = questions[index]!;
  const last = index === questions.length - 1;

  const pick = (option: number) => {
    setPicked(option);
    if (option === question.answer) {
      setRight(right + 1);
    }
  };
  const next = () => {
    if (last) {
      onDone(right, questions.length);
      return;
    }
    setPicked(undefined);
    setIndex(index + 1);
  };

  return (
    <>
      <Text style={styles.muted}>
        Question {index + 1} of {questions.length}
      </Text>
      <View style={styles.track}>
        <View
          style={[
            styles.fill,
            {width: `${((index + 1) / questions.length) * 100}%`},
          ]}
        />
      </View>
      <Text style={styles.question}>{question.question}</Text>
      {question.options.map((option, i) => (
        <Pressable
          key={option}
          accessibilityRole="button"
          disabled={picked !== undefined}
          testID={`quiz-option-${i}`}
          onPress={() => pick(i)}
          style={[
            styles.option,
            picked !== undefined && i === question.answer && styles.right,
            picked === i && i !== question.answer && styles.wrong,
          ]}>
          <Text style={styles.body}>{option}</Text>
        </Pressable>
      ))}
      {picked !== undefined && (
        <>
          <Text style={styles.body} testID="quiz-why">
            {picked === question.answer ? 'Correct. ' : 'Not quite. '}
            {question.why}
          </Text>
          <NeonButton
            label={last ? 'See result' : 'Next'}
            onPress={next}
            testID="quiz-next"
          />
        </>
      )}
    </>
  );
};

const Progress = observer(() => {
  const week = learnStore.week();
  const most = Math.max(1, ...week.map(day => day.count));
  return (
    <>
      <View style={styles.grid}>
        <Tile
          icon="fire"
          title={`${learnStore.streak()}`}
          detail="Day streak"
        />
        <Tile icon="star" title={`${learnStore.points}`} detail="Points" />
        <Tile
          icon="book-open-variant"
          title={`${learnStore.learnedWords.length}`}
          detail="Words learned"
        />
        <Tile
          icon="trophy"
          title={`${learnStore.bestScore}%`}
          detail="Best quiz"
        />
      </View>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Last 7 days</Text>
        <View style={styles.chart}>
          {week.map(day => (
            <View key={day.date.toISOString()} style={styles.column}>
              <LinearGradient
                colors={[NEON.cyan, NEON.violet]}
                style={[styles.bar, {height: 6 + (day.count / most) * 90}]}
              />
              <Text style={styles.muted}>{'SMTWTFS'[day.date.getDay()]}</Text>
            </View>
          ))}
        </View>
      </View>
    </>
  );
});

const TITLES: Record<Page, string> = {
  home: 'Sol',
  words: 'Daily Words',
  quiz: 'Quiz',
  result: 'Result',
  progress: 'Progress',
  speaking: 'Speaking Practice',
  listening: 'Listening Practice',
  grammar: 'Grammar Practice',
  conversation: 'Conversation Practice',
};

const greeting = (hour: number) =>
  hour < 12 ? 'Good morning!' : hour < 17 ? 'Good afternoon!' : 'Good evening!';

export const LearnScreen: React.FC = observer(() => {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const [page, setPage] = useState<Page>('home');
  const [result, setResult] = useState({right: 0, total: 0});

  // The phone's back button returns to Learn home before leaving the screen.
  useEffect(() => {
    if (page === 'home') {
      return;
    }
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        setPage('home');
        return true;
      },
    );
    return () => subscription.remove();
  }, [page]);

  const finishQuiz = (right: number, total: number) => {
    learnStore.recordQuiz(Math.round((right / total) * 100));
    setResult({right, total});
    setPage('result');
  };

  const tabs = [
    {icon: 'home', label: 'Learn', onPress: () => setPage('home')},
    {
      icon: 'chat-outline',
      label: 'Chat',
      onPress: () => navigation.navigate(ROUTES.CHAT as never),
    },
    {
      icon: 'account-heart-outline',
      label: 'Sol Studio',
      onPress: () => navigation.navigate(ROUTES.SOL_STUDIO as never),
    },
    {
      icon: 'cube-outline',
      label: 'Models',
      onPress: () => navigation.navigate(ROUTES.MODELS as never),
    },
    {
      icon: 'dots-horizontal',
      label: 'More',
      onPress: () => navigation.dispatch(DrawerActions.openDrawer()),
    },
  ];

  return (
    <LinearGradient colors={[NEON.top, NEON.bottom]} style={styles.flex}>
      {page !== 'speaking' &&
        page !== 'listening' &&
        page !== 'grammar' &&
        page !== 'conversation' && (
          <View style={[styles.header, {paddingTop: insets.top + 12}]}>
            {page !== 'home' && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Back"
                hitSlop={12}
                onPress={() => setPage('home')}>
                <Icon name="arrow-left" size={26} color={NEON.text} />
              </Pressable>
            )}
            <Text style={styles.title}>{TITLES[page]}</Text>
          </View>
        )}
      {page === 'speaking' ||
      page === 'listening' ||
      page === 'grammar' ||
      page === 'conversation' ? (
        <EnglishPracticeScreen
          mode={page}
          onBack={() => setPage('home')}
          onChat={() => navigation.navigate(ROUTES.CHAT as never)}
        />
      ) : (
        <ScrollView key={page} contentContainerStyle={styles.content}>
          {page === 'home' && (
            <>
              <LinearGradient
                colors={['#252F53', '#131A34', '#181630']}
                style={styles.hero}>
                <Text style={styles.heroTitle}>
                  {greeting(new Date().getHours())}
                </Text>
                <Text style={styles.body}>Ready to learn something new?</Text>
                <NeonButton
                  label="Start Lesson →"
                  onPress={() => setPage('words')}
                  testID="learn-start"
                />
              </LinearGradient>
              <View style={styles.grid}>
                <Tile
                  icon="book-open-variant"
                  title="Daily Words"
                  detail={`${dailyWords().length} words`}
                  onPress={() => setPage('words')}
                  testID="learn-tile-words"
                />
                <Tile
                  icon="help-circle-outline"
                  title="Quiz"
                  detail="10 questions"
                  onPress={() => setPage('quiz')}
                  testID="learn-tile-quiz"
                />
                <Tile
                  icon="chart-bar"
                  title="Progress"
                  detail={`${learnStore.streak()} day streak`}
                  onPress={() => setPage('progress')}
                  testID="learn-tile-progress"
                />
                <Tile
                  icon="microphone"
                  title="Speaking"
                  detail="Build confidence"
                  onPress={() => setPage('speaking')}
                />
                <Tile
                  icon="headphones"
                  title="Listening"
                  detail="Train your ear"
                  onPress={() => setPage('listening')}
                />
                <Tile
                  icon="book-open-page-variant"
                  title="Grammar"
                  detail="Learn the rules"
                  onPress={() => setPage('grammar')}
                />
                <Tile
                  icon="chat-processing-outline"
                  title="Conversation"
                  detail="Real-life role-play"
                  onPress={() => setPage('conversation')}
                />
              </View>
            </>
          )}
          {page === 'words' && <Words />}
          {page === 'quiz' && <Quiz onDone={finishQuiz} />}
          {page === 'result' && (
            <View style={styles.center}>
              <Icon name="trophy" size={96} color={NEON.gold} />
              <Text style={styles.heroTitle}>
                {result.right >= result.total * 0.7
                  ? 'Great job!'
                  : 'Keep going!'}
              </Text>
              <Text style={styles.body} testID="quiz-score">
                You got {result.right} out of {result.total}
              </Text>
              <NeonButton label="Try another" onPress={() => setPage('quiz')} />
            </View>
          )}
          {page === 'progress' && <Progress />}
        </ScrollView>
      )}
      {page !== 'speaking' &&
        page !== 'listening' &&
        page !== 'grammar' &&
        page !== 'conversation' && (
          <View style={[styles.tabs, {paddingBottom: insets.bottom + 6}]}>
            {tabs.map(tab => (
              <Pressable
                key={tab.label}
                accessibilityRole="button"
                onPress={tab.onPress}
                style={styles.tab}>
                <Icon
                  name={tab.icon}
                  size={24}
                  color={tab.label === 'Learn' ? NEON.pink : NEON.dim}
                />
                <Text style={styles.tabText}>{tab.label}</Text>
              </Pressable>
            ))}
          </View>
        )}
    </LinearGradient>
  );
});
