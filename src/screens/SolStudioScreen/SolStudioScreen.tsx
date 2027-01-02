import React, {useState, useEffect, useCallback} from 'react';
import {
  View,
  FlatList,
  RefreshControl,
  useWindowDimensions,
} from 'react-native';
import {Text} from 'react-native-paper';
import {observer} from 'mobx-react-lite';

import {PlusIcon} from '../../assets/icons';
import {CosmicScreenHeader} from '../../components/CosmicScreenHeader';
import {useTheme} from '../../hooks';
import {createStyles} from './styles';
import {chunkIntoRows, computeStudioGridLayout} from './studioGridLayout';
import {
  BottomActionBar,
  ExpandableSearch,
  FilterChips,
  StudioGridRow,
} from './components';
import type {FilterType} from './components';
import {StudioSheet} from '../../components/StudiosSheets';
import {
  createNewAssistantStudio,
  createNewRoleplayStudio,
  createNewVideoStudio,
  prepareStudioForEditing,
} from '../../utils/studio-templates';
import {studioStore} from '../../store';
import type {Studio} from '../../types/studio';
import {hasVideoCapability} from '../../utils/studio-capabilities';

/** Sol Studio is intentionally local-only. It never signs in or syncs; search, creation, editing, and management all
 * run against data stored on this device. */
export const SolStudioScreen: React.FC = observer(() => {
  const theme = useTheme();
  const styles = createStyles(theme);
  const {width: windowWidth} = useWindowDimensions();
  const [activeAction, setActiveAction] = useState<'search' | 'add'>('add');
  const [activeFilter, setActiveFilter] = useState<FilterType>('all');
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const [searchResults, setSearchResults] = useState<Studio[]>([]);
  const [showStudioSheet, setShowStudioSheet] = useState(false);
  const [currentStudio, setCurrentStudio] = useState<Partial<Studio> | null>(
    null,
  );
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    void studioStore.ready;
  }, []);

  const handleCreateStudio = (type: 'assistant' | 'roleplay' | 'video') => {
    const newStudio =
      type === 'roleplay'
        ? createNewRoleplayStudio()
        : type === 'video'
          ? createNewVideoStudio()
          : createNewAssistantStudio();
    setCurrentStudio(newStudio);
    setShowStudioSheet(true);
  };

  const handleEditStudio = (studio: Studio) => {
    setCurrentStudio(prepareStudioForEditing(studio));
    setShowStudioSheet(true);
  };

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await studioStore.ready;
    } finally {
      setRefreshing(false);
    }
  }, []);

  const localStudios = studioStore.getStudios();
  const visibleData: Studio[] = isSearchExpanded
    ? searchResults
    : activeFilter === 'video'
      ? localStudios.filter(hasVideoCapability)
      : localStudios;
  const {columns, cardWidth} = computeStudioGridLayout(windowWidth);
  const rows = chunkIntoRows(visibleData, columns);

  const renderEmptyState = () => (
    <View style={styles.emptyState}>
      <PlusIcon stroke={theme.colors.onSurfaceVariant} width={48} height={48} />
      <Text style={styles.emptyStateText}>
        {isSearchExpanded
          ? 'No matching creations found.'
          : 'Nothing here yet.\nCreate your first AI creation with the + button!'}
      </Text>
    </View>
  );

  return (
    <View style={styles.container}>
      <CosmicScreenHeader
        eyebrow="SOL AI STUDIO"
        title="Sol Studio"
        description="Your private AI creation space. Build and manage assistants, roleplay characters, and video agents directly on your device."
        icon="✧"
      />
      <ExpandableSearch
        isExpanded={isSearchExpanded}
        onToggle={() => setIsSearchExpanded(value => !value)}
        onSearchResults={setSearchResults}
      />
      <FilterChips
        activeFilter={activeFilter}
        onFilterChange={filter => {
          setActiveFilter(filter);
          setIsSearchExpanded(false);
          setSearchResults([]);
        }}
      />
      <FlatList
        data={rows}
        keyExtractor={row => row.key}
        renderItem={({item}) => (
          <StudioGridRow
            row={item}
            cardWidth={cardWidth}
            onStudioPress={studio => handleEditStudio(studio as Studio)}
          />
        )}
        contentContainerStyle={styles.listContainer}
        ListEmptyComponent={renderEmptyState}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[theme.colors.primary]}
          />
        }
        showsVerticalScrollIndicator={false}
        testID="sol-studio-flat-list"
      />
      <BottomActionBar
        activeAction={activeAction}
        onActionPress={action => {
          setActiveAction(action);
          if (action === 'search') {
            setIsSearchExpanded(value => !value);
          }
        }}
        onCreateStudio={handleCreateStudio}
      />
      {showStudioSheet && currentStudio && (
        <StudioSheet
          isVisible={showStudioSheet}
          onClose={() => {
            setShowStudioSheet(false);
            setCurrentStudio(null);
          }}
          studio={currentStudio}
        />
      )}
    </View>
  );
});

export default SolStudioScreen;
