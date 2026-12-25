<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class WorkflowLog extends Model
{
    use HasFactory;

    protected $fillable = [
        'content_id',
        'user_id',
        'from_status',
        'to_status',
        'action',
        'note',
    ];

    public function content(): BelongsTo
    {
        return $this->belongsTo(Content::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function getActionMetaAttribute(): array
    {
        return match ($this->action) {
            'created' => ['label' => 'Created', 'tone' => 'indigo'],
            'updated' => ['label' => 'Updated', 'tone' => 'slate'],
            'submitted' => ['label' => 'Submitted for Review', 'tone' => 'amber'],
            'approved' => ['label' => 'Approved', 'tone' => 'cyan'],
            'published' => ['label' => 'Published Live', 'tone' => 'emerald'],
            'rejected' => ['label' => 'Sent Back to Draft', 'tone' => 'rose'],
            'archived' => ['label' => 'Archived', 'tone' => 'rose'],
            'restored' => ['label' => 'Restored to Draft', 'tone' => 'indigo'],
            default => ['label' => ucfirst($this->action), 'tone' => 'slate'],
        };
    }
}
