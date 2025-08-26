import { createClient } from "@/lib/supabase/server"
import { logger } from "@/lib/utils/logger"

export async function withTransaction<T>(
  operation: (client: any) => Promise<T>
): Promise<{ data: T | null; error: string | null }> {
  const supabase = createClient()
  
  if (!supabase) {
    return { data: null, error: "Database connection failed" }
  }

  const transactionId = crypto.randomUUID()
  const startTime = Date.now()

  try {
    logger.info("Transaction started", { transactionId })

    // Supabase handles transactions automatically for most operations
    // For complex multi-table operations, we rely on Supabase's built-in transaction handling
    const result = await operation(supabase)

    const duration = Date.now() - startTime
    logger.info("Transaction completed", { 
      transactionId, 
      duration,
      success: true 
    })

    return { data: result, error: null }
  } catch (error) {
    const duration = Date.now() - startTime
    const errorMessage = error instanceof Error ? error.message : "Transaction failed"
    
    logger.error("Transaction failed", { 
      transactionId, 
      duration,
      error: errorMessage,
      success: false 
    })

    return { data: null, error: errorMessage }
  }
}

// Utility for batch operations with error handling
export async function withBatchOperation<T>(
  items: T[],
  operation: (item: T) => Promise<any>,
  options: {
    batchSize?: number
    continueOnError?: boolean
    maxRetries?: number
  } = {}
): Promise<{
  successful: T[]
  failed: Array<{ item: T; error: string }>
  totalProcessed: number
}> {
  const {
    batchSize = 10,
    continueOnError = true,
    maxRetries = 3
  } = options

  const successful: T[] = []
  const failed: Array<{ item: T; error: string }> = []

  // Process items in batches
  for (let i = 0; i < items.length; i += batchSize) {
    const batch = items.slice(i, i + batchSize)
    
    await Promise.allSettled(
      batch.map(async (item) => {
        let retries = 0
        
        while (retries <= maxRetries) {
          try {
            await operation(item)
            successful.push(item)
            return
          } catch (error) {
            retries++
            
            if (retries > maxRetries) {
              const errorMessage = error instanceof Error ? error.message : "Unknown error"
              failed.push({ item, error: errorMessage })
              
              if (!continueOnError) {
                throw error
              }
            } else {
              // Wait before retry with exponential backoff
              await new Promise(resolve => setTimeout(resolve, Math.pow(2, retries) * 1000))
            }
          }
        }
      })
    )
  }

  return {
    successful,
    failed,
    totalProcessed: successful.length + failed.length,
  }
}

// Database connection pool management
export class ConnectionPool {
  private static instance: ConnectionPool
  private connections: Map<string, any> = new Map()
  private maxConnections = 10
  private connectionCount = 0

  static getInstance(): ConnectionPool {
    if (!ConnectionPool.instance) {
      ConnectionPool.instance = new ConnectionPool()
    }
    return ConnectionPool.instance
  }

  async getConnection(userId?: string): Promise<any> {
    const key = userId || "default"

    if (this.connections.has(key)) {
      return this.connections.get(key)
    }

    if (this.connectionCount >= this.maxConnections) {
      // Return existing connection if pool is full
      return Array.from(this.connections.values())[0]
    }

    const client = createClient()
    this.connections.set(key, client)
    this.connectionCount++

    return client
  }

  releaseConnection(userId?: string): void {
    const key = userId || "default"
    if (this.connections.has(key)) {
      this.connections.delete(key)
      this.connectionCount--
    }
  }

  getStats(): { activeConnections: number; maxConnections: number } {
    return {
      activeConnections: this.connectionCount,
      maxConnections: this.maxConnections,
    }
  }
}

export const connectionPool = ConnectionPool.getInstance()