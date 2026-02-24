import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { expect } from "chai";
import {
  createMint,
  getOrCreateAssociatedTokenAccount,
  mintTo,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import { PublicKey, SystemProgram } from "@solana/web3.js";

describe("quadratic-funding", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  const program = anchor.workspace.quadraticFunding as Program;
  const wallet = provider.wallet as any;

  it("initializes dao, creates proposal, and casts vote", async () => {
    const daoName = `dao-${Date.now()}`;

    const [daoPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("dao"), wallet.publicKey.toBuffer(), Buffer.from(daoName)],
      program.programId
    );

    await program.methods
      .initDao(daoName)
      .accounts({
        creator: wallet.publicKey,
        daoAccount: daoPda,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    const proposalIndexBuffer = Buffer.alloc(8);
    proposalIndexBuffer.writeBigUInt64LE(0n);
    const [proposalPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("proposal"), daoPda.toBuffer(), proposalIndexBuffer],
      program.programId
    );

    await program.methods
      .initProposal("proposal metadata")
      .accounts({
        creator: wallet.publicKey,
        daoAccount: daoPda,
        proposal: proposalPda,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    const mint = await createMint(
      provider.connection,
      wallet.payer,
      wallet.publicKey,
      null,
      0
    );

    const creatorTokenAccount = await getOrCreateAssociatedTokenAccount(
      provider.connection,
      wallet.payer,
      mint,
      wallet.publicKey
    );

    await mintTo(
      provider.connection,
      wallet.payer,
      mint,
      creatorTokenAccount.address,
      wallet.publicKey,
      100
    );

    const [votePda] = PublicKey.findProgramAddressSync(
      [Buffer.from("vote"), wallet.publicKey.toBuffer(), proposalPda.toBuffer()],
      program.programId
    );

    await program.methods
      .castVote(1)
      .accounts({
        voter: wallet.publicKey,
        dao: daoPda,
        proposal: proposalPda,
        voteAccount: votePda,
        creatorTokenAccount: creatorTokenAccount.address,
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    const daoAccount = await (program.account as any).dao.fetch(daoPda);
    const proposalAccount = await (program.account as any).proposal.fetch(proposalPda);
    const voteAccount = await (program.account as any).vote.fetch(votePda);

    expect(daoAccount.name).to.equal(daoName);
    expect(daoAccount.proposalCount.toNumber()).to.equal(1);

    expect(proposalAccount.metadata).to.equal("proposal metadata");
    expect(proposalAccount.yesVoteCount.toNumber()).to.equal(10);
    expect(proposalAccount.noVoteCount.toNumber()).to.equal(0);

    expect(voteAccount.authority.toBase58()).to.equal(wallet.publicKey.toBase58());
    expect(voteAccount.voteType).to.equal(1);
    expect(voteAccount.voteCredits.toNumber()).to.equal(10);
  });
});
