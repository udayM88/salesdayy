export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      agent_activity_events: {
        Row: {
          actor_id: string | null
          call_id: string | null
          campaign_id: string | null
          event_type: string
          id: string
          lead_id: string | null
          metadata: NonNullable<Json>
          occurred_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          call_id?: string | null
          campaign_id?: string | null
          event_type: string
          id?: string
          lead_id?: string | null
          metadata?: NonNullable<Json>
          occurred_at?: string
          user_id: string
        }
        Update: {
          actor_id?: string | null
          call_id?: string | null
          campaign_id?: string | null
          event_type?: string
          id?: string
          lead_id?: string | null
          metadata?: NonNullable<Json>
          occurred_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_activity_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_activity_events_call_id_fkey"
            columns: ["call_id"]
            isOneToOne: false
            referencedRelation: "calls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_activity_events_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_activity_events_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_activity_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_shift_schedules: {
        Row: {
          created_at: string
          created_by: string
          effective_from: string
          end_time: string
          id: string
          start_time: string
          user_id: string
          workdays: number[]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          effective_from: string
          end_time: string
          id?: string
          start_time: string
          user_id: string
          workdays: number[]
        }
        Update: {
          created_at?: string
          created_by?: string
          effective_from?: string
          end_time?: string
          id?: string
          start_time?: string
          user_id?: string
          workdays?: number[]
        }
        Relationships: [
          {
            foreignKeyName: "agent_shift_schedules_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_shift_schedules_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      battlecards: {
        Row: {
          active: boolean
          created_at: string
          id: string
          objection: string
          question: string
          response: string
          title: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          objection: string
          question?: string
          response: string
          title: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          objection?: string
          question?: string
          response?: string
          title?: string
        }
        Relationships: []
      }
      breaks: {
        Row: {
          ended_at: string | null
          id: string
          kind: string
          shift_id: string
          started_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ended_at?: string | null
          id?: string
          kind: string
          shift_id: string
          started_at?: string
          user_id: string
        }
        Update: {
          ended_at?: string | null
          id?: string
          kind?: string
          shift_id?: string
          started_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "breaks_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "shifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "breaks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      call_coaching: {
        Row: {
          call_id: string
          created_at: string
          id: string
          response: NonNullable<Json>
          utterance: string
        }
        ComputedFields: never
        Insert: {
          call_id: string
          created_at?: string
          id?: string
          response: NonNullable<Json>
          utterance: string
        }
        Update: {
          call_id?: string
          created_at?: string
          id?: string
          response?: NonNullable<Json>
          utterance?: string
        }
        Relationships: [
          {
            foreignKeyName: "call_coaching_call_id_fkey"
            columns: ["call_id"]
            isOneToOne: false
            referencedRelation: "calls"
            referencedColumns: ["id"]
          },
        ]
      }
      call_reviews: {
        Row: {
          analysis_error: string | null
          analysis_status: string
          audit: Json | null
          call_id: string
          recording_error: string | null
          recording_path: string | null
          recording_source: string
          recording_status: string
          segments: NonNullable<Json>
          transcript: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          analysis_error?: string | null
          analysis_status?: string
          audit?: Json | null
          call_id: string
          recording_error?: string | null
          recording_path?: string | null
          recording_source?: string
          recording_status?: string
          segments?: NonNullable<Json>
          transcript?: string
          updated_at?: string
        }
        Update: {
          analysis_error?: string | null
          analysis_status?: string
          audit?: Json | null
          call_id?: string
          recording_error?: string | null
          recording_path?: string | null
          recording_source?: string
          recording_status?: string
          segments?: NonNullable<Json>
          transcript?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "call_reviews_call_id_fkey"
            columns: ["call_id"]
            isOneToOne: true
            referencedRelation: "calls"
            referencedColumns: ["id"]
          },
        ]
      }
      calls: {
        Row: {
          campaign_id: string | null
          connected: boolean
          connected_at: string | null
          created_at: string
          disposition: Database["public"]["Enums"]["call_disposition"] | null
          dnc_override: boolean
          ended_at: string | null
          id: string
          lead_id: string
          notes: string
          phone: string
          recording_seconds: number
          started_at: string
          status: string
          supervisor_id: string | null
          supervisor_mode: string | null
          talk_seconds: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          campaign_id?: string | null
          connected?: boolean
          connected_at?: string | null
          created_at?: string
          disposition?: Database["public"]["Enums"]["call_disposition"] | null
          dnc_override?: boolean
          ended_at?: string | null
          id?: string
          lead_id: string
          notes?: string
          phone?: string
          recording_seconds?: number
          started_at?: string
          status?: string
          supervisor_id?: string | null
          supervisor_mode?: string | null
          talk_seconds?: number
          user_id: string
        }
        Update: {
          campaign_id?: string | null
          connected?: boolean
          connected_at?: string | null
          created_at?: string
          disposition?: Database["public"]["Enums"]["call_disposition"] | null
          dnc_override?: boolean
          ended_at?: string | null
          id?: string
          lead_id?: string
          notes?: string
          phone?: string
          recording_seconds?: number
          started_at?: string
          status?: string
          supervisor_id?: string | null
          supervisor_mode?: string | null
          talk_seconds?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "calls_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calls_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calls_supervisor_id_fkey"
            columns: ["supervisor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calls_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_resources: {
        Row: {
          active: boolean
          campaign_id: string
          created_at: string
          created_by: string
          file_path: string
          file_size: number
          id: string
          kind: string
          mime_type: string
          original_name: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          campaign_id: string
          created_at?: string
          created_by: string
          file_path: string
          file_size: number
          id?: string
          kind: string
          mime_type: string
          original_name: string
          title: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          campaign_id?: string
          created_at?: string
          created_by?: string
          file_path?: string
          file_size?: number
          id?: string
          kind?: string
          mime_type?: string
          original_name?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_resources_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_resources_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      campaigns: {
        Row: {
          created_at: string
          description: string
          id: string
          name: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          id?: string
          name: string
          status?: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          name?: string
          status?: string
        }
        Relationships: []
      }
      dashboard_layouts: {
        Row: {
          id: string
          is_default: boolean
          layout: NonNullable<Json>
          role: Database["public"]["Enums"]["app_role"] | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          is_default?: boolean
          layout?: NonNullable<Json>
          role?: Database["public"]["Enums"]["app_role"] | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          id?: string
          is_default?: boolean
          layout?: NonNullable<Json>
          role?: Database["public"]["Enums"]["app_role"] | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dashboard_layouts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_quality_reviews: {
        Row: {
          call_id: string
          created_at: string
          delivery_route: string | null
          feedback: string
          human_rating: number | null
          id: string
          lead_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          call_id: string
          created_at?: string
          delivery_route?: string | null
          feedback?: string
          human_rating?: number | null
          id?: string
          lead_id: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          user_id: string
        }
        Update: {
          call_id?: string
          created_at?: string
          delivery_route?: string | null
          feedback?: string
          human_rating?: number | null
          id?: string
          lead_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_quality_reviews_call_id_fkey"
            columns: ["call_id"]
            isOneToOne: true
            referencedRelation: "calls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_quality_reviews_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_quality_reviews_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_quality_reviews_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          assigned_to: string | null
          callback_at: string | null
          callback_claimed_at: string | null
          callback_reason: string
          callback_state: string
          campaign_id: string
          company: string
          created_at: string
          email: string
          first_name: string
          id: string
          is_dnc: boolean
          job_title: string
          last_called_at: string | null
          last_name: string
          linkedin_url: string
          notes: string
          phone: string
          status: Database["public"]["Enums"]["lead_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          callback_at?: string | null
          callback_claimed_at?: string | null
          callback_reason?: string
          callback_state?: string
          campaign_id: string
          company?: string
          created_at?: string
          email?: string
          first_name?: string
          id?: string
          is_dnc?: boolean
          job_title?: string
          last_called_at?: string | null
          last_name?: string
          linkedin_url?: string
          notes?: string
          phone?: string
          status?: Database["public"]["Enums"]["lead_status"]
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          callback_at?: string | null
          callback_claimed_at?: string | null
          callback_reason?: string
          callback_state?: string
          campaign_id?: string
          company?: string
          created_at?: string
          email?: string
          first_name?: string
          id?: string
          is_dnc?: boolean
          job_title?: string
          last_called_at?: string | null
          last_name?: string
          linkedin_url?: string
          notes?: string
          phone?: string
          status?: Database["public"]["Enums"]["lead_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "leads_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          access_changed_at: string | null
          access_changed_by: string | null
          access_status: string
          created_at: string
          email: string
          full_name: string
          id: string
          status: Database["public"]["Enums"]["agent_status"]
          status_since: string
          title: string
        }
        ComputedFields: never
        Insert: {
          access_changed_at?: string | null
          access_changed_by?: string | null
          access_status?: string
          created_at?: string
          email?: string
          full_name?: string
          id: string
          status?: Database["public"]["Enums"]["agent_status"]
          status_since?: string
          title?: string
        }
        Update: {
          access_changed_at?: string | null
          access_changed_by?: string | null
          access_status?: string
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          status?: Database["public"]["Enums"]["agent_status"]
          status_since?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_access_changed_by_fkey"
            columns: ["access_changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      shifts: {
        Row: {
          clock_in: string
          clock_out: string | null
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          clock_in?: string
          clock_out?: string | null
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          clock_in?: string
          clock_out?: string | null
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shifts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      voicemail_templates: {
        Row: {
          created_at: string
          id: string
          recording_path: string
          script: string
          shared: boolean
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          recording_path: string
          script?: string
          shared?: boolean
          title: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          recording_path?: string
          script?: string
          shared?: boolean
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "voicemail_templates_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_access_settings: {
        Row: {
          demo_access_enabled: boolean
          id: boolean
        }
        ComputedFields: never
        Insert: {
          demo_access_enabled?: boolean
          id?: boolean
        }
        Update: {
          demo_access_enabled?: boolean
          id?: boolean
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      claim_callback: {
        Args: { _expected_at: string; _lead_id: string }
        Returns: boolean
      }
      dashboard_snapshot: {
        Args: { _agent: string; _campaign: string; _from: string; _to: string }
        Returns: Json
      }
      dashboard_snapshot_filtered: {
        Args: { _agent: string; _campaign: string; _from: string; _to: string }
        Returns: Json
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      has_workspace_access: { Args: { _user_id: string }; Returns: boolean }
      set_demo_access: { Args: { _enabled: boolean }; Returns: undefined }
      shift_call_metrics: {
        Args: { _from: string; _to: string }
        Returns: {
          avg_talk: number
          calls: number
          connected: number
        }[]
      }
    }
    Enums: {
      agent_status: "offline" | "available" | "on_break" | "on_call"
      app_role: "admin" | "bdr" | "super_admin"
      call_disposition:
        | "meeting_booked"
        | "lead_lost"
        | "dnc"
        | "voicemail"
        | "not_interested"
        | "callback_requested"
      lead_status:
        | "new"
        | "contacted"
        | "callback"
        | "interested"
        | "meeting_booked"
        | "not_interested"
        | "voicemail"
        | "lost"
        | "dnc"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      agent_status: ["offline", "available", "on_break", "on_call"],
      app_role: ["admin", "bdr", "super_admin"],
      call_disposition: [
        "meeting_booked",
        "lead_lost",
        "dnc",
        "voicemail",
        "not_interested",
        "callback_requested",
      ],
      lead_status: [
        "new",
        "contacted",
        "callback",
        "interested",
        "meeting_booked",
        "not_interested",
        "voicemail",
        "lost",
        "dnc",
      ],
    },
  },
} as const
