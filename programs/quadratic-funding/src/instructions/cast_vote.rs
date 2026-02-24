use anchor_lang::prelude::*;
use anchor_spl::token::Token;

use crate::state::{Dao, Proposal, Vote};

#[derive(Accounts)]
pub struct CastVote<'info> {
	#[account(mut)]
	pub voter: Signer<'info>,

	pub dao: Account<'info, Dao>,
	#[account(mut)]
	pub proposal: Account<'info, Proposal>,

	#[account(
		init,
		payer = voter,
		space = 8 + Vote::INIT_SPACE,
		seeds = [b"vote", voter.key().as_ref(), proposal.key().as_ref()],
		bump
	)]
	pub vote_account: Account<'info, Vote>,

	#[account(
		token::authority = voter,
	)]
	pub creator_token_account: Account<'info, anchor_spl::token::TokenAccount>,
	pub token_program: Program<'info, Token>,

	pub system_program: Program<'info, System>,
}

pub fn cast_vote(ctx: Context<CastVote>, vote_type: u8) -> Result<()> {
	let vote_account: &mut Account<'_, Vote> = &mut ctx.accounts.vote_account;
	let proposal_account: &mut Account<'_, Proposal> = &mut ctx.accounts.proposal;

	let voting_credits: u64 = (ctx.accounts.creator_token_account.amount as f64).sqrt() as u64;

	if vote_type == 1 {
		proposal_account.yes_vote_count = proposal_account.yes_vote_count.saturating_add(voting_credits);
	} else {
		proposal_account.no_vote_count = proposal_account.no_vote_count.saturating_add(voting_credits);
	}

	vote_account.set_inner(Vote {
		authority: ctx.accounts.voter.key(),
		vote_type,
		vote_credits: voting_credits,
		bump: ctx.bumps.vote_account,
	});

	Ok(())
}
