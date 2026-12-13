import { supabase } from '../../../lib/supabase';
import { createTemplateObjects } from '../catalog';
import { StudioProject, TemplateId } from '../types';

const STORAGE_PROJECT_KEY = 'playard_crate_studio_project_v1';

export function loadStudioProject(): StudioProject {
    try {
        const raw = localStorage.getItem(STORAGE_PROJECT_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && Array.isArray(parsed.objects) && parsed.objects.length > 0) {
                return {
                    title: String(parsed.title || 'My Crate Game'),
                    sky: parsed.sky || 'cyber',
                    objects: parsed.objects,
                };
            }
        }
    } catch {
        // ignore
    }
    return {
        title: 'My Crate Game',
        sky: 'day',
        objects: createTemplateObjects('baseplate'),
    };
}

export function saveStudioProject(project: StudioProject): void {
    try {
        localStorage.setItem(STORAGE_PROJECT_KEY, JSON.stringify(project));
    } catch {
        // ignore
    }
}

export function resetStudioTemplate(project: StudioProject, template: TemplateId): StudioProject {
    const next: StudioProject = {
        ...project,
        objects: createTemplateObjects(template),
    };
    saveStudioProject(next);
    return next;
}

export async function publishStudioProject(project: StudioProject, creatorName: string): Promise<{ ok: boolean; error?: string }> {
    if (!supabase) return { ok: false, error: 'Cloud unavailable' };
    try {
        const id = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `crate_${Date.now()}`;
        const { error } = await supabase.from('user_created_games').insert({
            id,
            title: project.title.trim() || 'My Crate Game',
            description: JSON.stringify({
                studioVersion: 1,
                sky: project.sky,
                objects: project.objects,
            }),
            creator_username: creatorName || 'Player',
            category: 'community_game',
            status: 'approved',
        });
        if (error) return { ok: false, error: error.message };
        return { ok: true };
    } catch (e: any) {
        return { ok: false, error: e?.message || 'Publish failed' };
    }
}
