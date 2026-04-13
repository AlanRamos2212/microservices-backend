export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          username: string | null
          email: string | null
          nombre_completo: string | null
          direccion: string | null
          telefono: string
          fecha_inicio: string | null
          last_login: string | null
          creado_en: string | null
        }
        Insert: {
          id: string
          username?: string | null
          email?: string | null
          nombre_completo?: string | null
          direccion?: string | null
          telefono: string
          fecha_inicio?: string | null
          last_login?: string | null
          creado_en?: string | null
        }
        Update: {
          id?: string
          username?: string | null
          email?: string | null
          nombre_completo?: string | null
          direccion?: string | null
          telefono?: string
          fecha_inicio?: string | null
          last_login?: string | null
          creado_en?: string | null
        }
      }
      permisos: {
        Row: {
          id: string
          nombre: string
          descripcion: string | null
          creado_en: string | null
        }
        Update: {
          nombre?: string
          descripcion?: string | null
        }
      }
      grupos: {
        Row: {
          id: string
          nombre: string
          descripcion: string | null
          creador_id: string | null
          creado_en: string | null
        }
        Insert: {
          id?: string
          nombre: string
          descripcion?: string | null
          creador_id?: string | null
          creado_en?: string | null
        }
        Update: {
          nombre?: string
          descripcion?: string | null
          creador_id?: string | null
        }
      }
      usuarios_grupos: {
        Row: {
          usuario_id: string
          grupo_id: string
          fecha_unido: string | null
        }
        Insert: {
          usuario_id: string
          grupo_id: string
          fecha_unido?: string | null
        }
        Update: {
          grupo_id?: string
        }
      }
      estados: {
        Row: {
          id: string
          nombre: string
          color: string | null
        }
        Update: {
          nombre?: string
          color?: string | null
        }
      }
      prioridades: {
        Row: {
          id: string
          nombre: string
          orden: number | null
        }
        Update: {
          nombre?: string
          orden?: number | null
        }
      }
      tickets: {
        Row: {
          id: string
          grupo_id: string
          titulo: string
          descripcion: string | null
          autor_id: string
          asignado_id: string | null
          estado_id: string
          prioridad_id: string
          creado_en: string | null
          fecha_final: string | null
        }
        Insert: {
          id?: string
          grupo_id: string
          titulo: string
          descripcion?: string | null
          autor_id: string
          asignado_id?: string | null
          estado_id: string
          prioridad_id: string
          creado_en?: string | null
          fecha_final?: string | null
        }
        Update: {
          grupo_id?: string
          titulo?: string
          descripcion?: string | null
          asignado_id?: string | null
          estado_id?: string
          prioridad_id?: string
          fecha_final?: string | null
        }
      }
      comentarios: {
        Row: {
          id: string
          ticket_id: string
          autor_id: string
          contenido: string
          creado_en: string | null
        }
        Update: {
          contenido?: string
        }
      }
    }
  }
}
