export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          email: string;
          username: string;
          photo_url: string | null;
          current_streak: number;
          best_streak: number;
          is_pro: boolean;
          pro_expires_at: string | null;
          calendar_sync_enabled: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          email: string;
          username: string;
          photo_url?: string | null;
          current_streak?: number;
          best_streak?: number;
          is_pro?: boolean;
          pro_expires_at?: string | null;
          calendar_sync_enabled?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          username?: string;
          photo_url?: string | null;
          current_streak?: number;
          best_streak?: number;
          is_pro?: boolean;
          pro_expires_at?: string | null;
          calendar_sync_enabled?: boolean;
          created_at?: string;
          updated_at?: string;
        };
      };
      tasks: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          description: string;
          scheduled_time: string;
          repeat_days: number[];
          created_at: string;
          completed_dates: string[];
          type: 'habit' | 'todo';
          due_date: string | null;
          priority: 'low' | 'medium' | 'high';
          energy: 'low' | 'medium' | 'high';
          estimate_minutes: number;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          description?: string;
          scheduled_time: string;
          repeat_days?: number[];
          created_at?: string;
          completed_dates?: string[];
          type?: 'habit' | 'todo';
          due_date?: string | null;
          priority?: 'low' | 'medium' | 'high';
          energy?: 'low' | 'medium' | 'high';
          estimate_minutes?: number;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          description?: string;
          scheduled_time?: string;
          repeat_days?: number[];
          created_at?: string;
          completed_dates?: string[];
          type?: 'habit' | 'todo';
          due_date?: string | null;
          priority?: 'low' | 'medium' | 'high';
          energy?: 'low' | 'medium' | 'high';
          estimate_minutes?: number;
        };
      };
      streak_data: {
        Row: {
          user_id: string;
          current_streak: number;
          best_streak: number;
          last_check_date: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          current_streak?: number;
          best_streak?: number;
          last_check_date: string;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          current_streak?: number;
          best_streak?: number;
          last_check_date?: string;
          updated_at?: string;
        };
      };
      friends: {
        Row: {
          id: string;
          user_id: string;
          friend_id: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          friend_id: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          friend_id?: string;
          created_at?: string;
        };
      };
      accountability_pairs: {
        Row: {
          id: string;
          task_id: string;
          owner_id: string;
          partner_id: string;
          status: 'pending' | 'active' | 'declined';
          created_at: string;
        };
        Insert: {
          id?: string;
          task_id: string;
          owner_id: string;
          partner_id: string;
          status?: 'pending' | 'active' | 'declined';
          created_at?: string;
        };
        Update: {
          id?: string;
          task_id?: string;
          owner_id?: string;
          partner_id?: string;
          status?: 'pending' | 'active' | 'declined';
          created_at?: string;
        };
      };
    };
    Functions: {
      search_profiles: {
        Args: { search_query: string };
        Returns: {
          id: string;
          username: string;
          photo_url: string | null;
          current_streak: number;
          best_streak: number;
        }[];
      };
      get_friends: {
        Args: Record<string, never>;
        Returns: {
          id: string;
          username: string;
          photo_url: string | null;
          current_streak: number;
          best_streak: number;
        }[];
      };
      get_accountability_pairs: {
        Args: Record<string, never>;
        Returns: {
          id: string;
          task_id: string;
          task_name: string;
          owner_id: string;
          partner_id: string;
          status: string;
          partner_username: string;
          partner_photo_url: string | null;
          partner_completed_today: boolean;
          owner_completed_today: boolean;
          is_owner: boolean;
        }[];
      };
    };
  };
}
