import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { normalizeHomeSectionOrder } from '@/lib/home-layout';
import { homeQueryOptions, isHomePreviews, readHomeBanners, type HomeCategoryItem } from './homeQueries';
import { queryClient } from './queryClient';

const categories = homeQueryOptions.categories('en');
const editorial = homeQueryOptions.editorial();
const previews = homeQueryOptions.previews();
const CATEGORY_KEY = 'kouponly.home.categories.v1';
const EDITORIAL_KEY = 'kouponly.home.editorial.v1';
const PREVIEW_KEY = 'kouponly.home.previews.v1';
const MAX_AGE = 24 * 60 * 60 * 1000;
const PREVIEW_MAX_AGE = 5 * 60 * 1000;
const PREVIEW_SECTIONS = new Set(['new-deals', 'trending-offers', 'brand-logos']);

function readSnapshot(raw: string | null, maxAge = MAX_AGE) {
  try {
    const saved = raw ? JSON.parse(raw) : null;
    if (typeof saved?.savedAt !== 'number') return undefined;
    const age = Date.now() - saved?.savedAt;
    return age >= 0 && age < maxAge ? saved : undefined;
  } catch {
    return undefined;
  }
}

export function useHomeContent() {
  const categoryQuery = useQuery({ ...categories, refetchOnMount: true });
  const editorialQuery = useQuery({ ...editorial, refetchOnMount: true });
  const previewQuery = useQuery({
    ...previews,
    enabled: editorialQuery.data?.order.some(id => PREVIEW_SECTIONS.has(id)) ?? true,
  });

  useEffect(() => {
    let active = true;
    void AsyncStorage.multiGet([CATEGORY_KEY, EDITORIAL_KEY, PREVIEW_KEY]).then(entries => {
      if (!active) return;
      const savedCategories = readSnapshot(entries[0]?.[1] ?? null);
      const savedEditorial = readSnapshot(entries[1]?.[1] ?? null);
      const savedPreviews = readSnapshot(entries[2]?.[1] ?? null, PREVIEW_MAX_AGE);
      if (queryClient.getQueryData(categories.queryKey) === undefined && Array.isArray(savedCategories?.data)
        && savedCategories.data.every((row: HomeCategoryItem) => typeof row?.id === 'string' && typeof row.name === 'string')) {
        queryClient.setQueryData(categories.queryKey, savedCategories.data, { updatedAt: savedCategories.savedAt });
      }
      if (queryClient.getQueryData(editorial.queryKey) === undefined && Array.isArray(savedEditorial?.data?.order)
        && Array.isArray(savedEditorial.data.banners)) {
        queryClient.setQueryData(editorial.queryKey, {
          order: normalizeHomeSectionOrder(savedEditorial.data.order),
          banners: readHomeBanners(savedEditorial.data.banners),
        }, { updatedAt: savedEditorial.savedAt });
      }
      if (queryClient.getQueryData(previews.queryKey) === undefined && isHomePreviews(savedPreviews?.data)) {
        queryClient.setQueryData(previews.queryKey, savedPreviews.data, { updatedAt: savedPreviews.savedAt });
      }
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  const { data: categoryData, dataUpdatedAt: categoriesUpdatedAt } = categoryQuery;
  const { data: editorialData, dataUpdatedAt: editorialUpdatedAt } = editorialQuery;
  const { data: previewData, dataUpdatedAt: previewsUpdatedAt } = previewQuery;
  useEffect(() => {
    if (categoryData) void AsyncStorage.setItem(CATEGORY_KEY, JSON.stringify({ data: categoryData, savedAt: categoriesUpdatedAt })).catch(() => {});
  }, [categoryData, categoriesUpdatedAt]);
  useEffect(() => {
    if (editorialData) void AsyncStorage.setItem(EDITORIAL_KEY, JSON.stringify({ data: editorialData, savedAt: editorialUpdatedAt })).catch(() => {});
  }, [editorialData, editorialUpdatedAt]);
  useEffect(() => {
    if (previewData) void AsyncStorage.setItem(PREVIEW_KEY, JSON.stringify({ data: previewData, savedAt: previewsUpdatedAt })).catch(() => {});
  }, [previewData, previewsUpdatedAt]);

  useEffect(() => {
    const listener = AppState.addEventListener('change', state => {
      if (state !== 'active') return;
      void queryClient.invalidateQueries({ queryKey: categories.queryKey });
      void queryClient.invalidateQueries({ queryKey: editorial.queryKey });
      void queryClient.invalidateQueries({ queryKey: previews.queryKey });
    });
    return () => listener.remove();
  }, []);

  return { categories: categoryQuery, editorial: editorialQuery, previews: previewQuery };
}
